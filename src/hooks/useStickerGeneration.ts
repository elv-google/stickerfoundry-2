import { useCallback, useEffect, useRef } from 'react';
import {
  bumpGenerationRunId,
  getGenerationRunId,
  getMemoryPhoto,
  loadInitialPhoto,
  setMemoryPhoto,
  useAppContext,
  useEventConfig,
} from '../contexts/AppContext';
import { useBooth } from '../contexts/BoothAuthContext';
import { fetchWithAuth } from '../services/firebase';
import { trackMetric } from '../services/analytics';
import {
  assemblePrintSheetClient,
  optimizeCaptureImage,
  processGreenScreen,
} from '../services/imageProcessing';
import {
  createConcurrencyLimiter,
  DEFAULT_INDIVIDUAL_PROMPTS,
  extractPromptMeta,
  generateStickerPrompts,
  STYLE_GUIDANCE_LIST,
  withRetry,
} from '../services/prompts';
import { getInterleavedStickers } from '../utils/helpers';

export function useStickerGeneration() {
  const {
    setIsGenerating,
    appState,
    setAppState,
    setErrorMessage,
    setGenerationProgress,
    setCurrentPrompts,
    mode,
    capturedImageSrc,
    setCapturedImageSrc,
    promptText,
    setPromptText,
    isAutoPrompt,
    setIsAutoPrompt,
    userName,
    includeNameOnStickers,
    finalStickerUrls,
    setFinalStickerUrls,
    setStickerQuantities,
    setPrintSheetUrl,
    addSheetToHistory,
    layoutType,
    customTemplateUrl,
    stickerProgress,
    updateStickerProgress,
    removeStickerProgress,
    addVerboseLog,
    resetProgress,
    aiModel,
    stickerHistory,
    addToStickerHistory,
    selectedStickerUrls,
    setSelectedStickerUrls,
  } = useAppContext();

  const appStateRef = useRef(appState);
  useEffect(() => {
    appStateRef.current = appState;
  }, [appState]);

  const { eventName, individualPrompts, tvPrompts } = useEventConfig();
  const { boothId } = useBooth();

  const handleGenerate = async (
    imageOverride?: string,
    countOverride?: number,
    promptOverride?: string,
    inPlace = false,
    includeNameOverride?: boolean,
    themeOptions?: { eventTheme?: string; themeEvery?: boolean }
  ) => {
    const runId = bumpGenerationRunId();
    const isCancelled = () => runId !== getGenerationRunId();
    const hadNoSelectedStickers = selectedStickerUrls.length === 0;

    if (promptOverride && promptOverride.trim()) {
      setPromptText(promptOverride);
      setIsAutoPrompt(false);
    }

    let sourcePhoto = imageOverride || capturedImageSrc || getMemoryPhoto();
    if (!sourcePhoto) {
      sourcePhoto = await loadInitialPhoto();
      if (sourcePhoto) {
        setCapturedImageSrc(sourcePhoto);
      }
    }

    const effectivePrompt =
      promptOverride !== undefined ? promptOverride : promptText;

    if (!sourcePhoto) {
      setErrorMessage(
        'No photo found in memory. Please snap or upload a photo first!'
      );
      return;
    }

    if (
      !isAutoPrompt &&
      !promptOverride &&
      mode === 'individual' &&
      !effectivePrompt
    ) {
      setErrorMessage('Please enter a custom prompt to generate stickers.');
      return;
    }

    setMemoryPhoto(sourcePhoto);
    setIsGenerating(true);

    const includeName =
      includeNameOverride !== undefined
        ? includeNameOverride
        : includeNameOnStickers;

    if (!inPlace) {
      trackMetric('generate_batch_initial', boothId);
      trackMetric(
        includeName ? 'name_on_stickers_on' : 'name_on_stickers_off',
        boothId
      );
    }

    let navigatedToSuccess = inPlace;

    if (inPlace) {
      resetProgress();
      const total = countOverride || 8;
      const firstLine = promptOverride
        ? promptOverride
            .split(/\r?\n/)[0]
            .replace(/^[-*•\d.)\s]+/, '')
            .trim()
        : effectivePrompt
        ? effectivePrompt
            .split(/\r?\n/)[0]
            .replace(/^[-*•\d.)\s]+/, '')
            .trim()
        : 'Custom theme';

      for (let idx = 1; idx <= total; idx++) {
        updateStickerProgress(idx, {
          id: idx,
          theme: firstLine
            ? `Custom: ${firstLine.slice(0, 26)}`
            : `Custom sticker ${idx}`,
          status: 'pending',
          progressText: 'Dreaming up ideas',
        });
      }
    } else {
      setAppState('LOADING');
      resetProgress();
      setFinalStickerUrls([]);
      const total = countOverride || 8;
      updateStickerProgress(0, {
        id: 0,
        theme: 'Original Photo Upload',
        status: 'uploading',
        progressText: 'Preparing photo...',
      });
      for (let idx = 1; idx <= total; idx++) {
        updateStickerProgress(idx, {
          id: idx,
          theme: 'Thinking up ideas...',
          status: 'pending',
          progressText: 'Dreaming up ideas',
        });
      }
    }

    setErrorMessage(null);
    setGenerationProgress('Starting generation...');

    try {
      const cleanName = includeName && userName ? userName.trim() : '';
      const targetCount = countOverride || 8;
      const isCustom =
        !isAutoPrompt ||
        !!promptOverride ||
        (!!effectivePrompt && effectivePrompt.trim().length > 0);
      const eventTheme =
        typeof themeOptions?.eventTheme === 'string'
          ? themeOptions.eventTheme.trim()
          : '';
      const hasEventTheme = eventTheme.length > 0;

      let rawConcepts: string[] = [];
      const customLines = (effectivePrompt || '')
        .split(/\r?\n/)
        .map((line) => line.replace(/^[-*•\d.)\s]+/, '').trim())
        .filter((line) => line.length > 0);

      if (!hasEventTheme && isCustom && customLines.length > 0) {
        addVerboseLog(
          `Randomly assigning ${customLines.length} newline-delimited prompt(s) across ${targetCount} stickers.`
        );
        if (customLines.length > 1 && customLines.length <= targetCount) {
          const pool = [...customLines];
          while (pool.length < targetCount) {
            pool.push(
              customLines[Math.floor(Math.random() * customLines.length)]
            );
          }
          for (let i = pool.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [pool[i], pool[j]] = [pool[j], pool[i]];
          }
          rawConcepts = pool.slice(0, targetCount);
        } else {
          for (let i = 0; i < targetCount; i++) {
            rawConcepts.push(
              customLines[Math.floor(Math.random() * customLines.length)]
            );
          }
        }
      } else {
        const joinedUserPrompt =
          hasEventTheme && customLines.length > 0
            ? customLines.join('; ')
            : effectivePrompt;

        try {
          rawConcepts = await generateStickerPrompts({
            userName: cleanName,
            userPrompt: joinedUserPrompt,
            isCustom: isCustom || hasEventTheme,
            mode,
            count: targetCount,
            addVerboseLog,
            eventTheme: hasEventTheme ? eventTheme : undefined,
            themeEvery: themeOptions?.themeEvery,
            boothId: boothId || undefined,
          });
          if (isCancelled()) return;
          addVerboseLog(
            `Gemini created ${rawConcepts.length} fresh sticker concepts!`
          );
        } catch (err: any) {
          if (
            err?.limiter ||
            err?.status === 400 ||
            err?.status === 401 ||
            err?.status === 403
          ) {
            throw err;
          }

          addVerboseLog(
            `Prompt AI note: ${err?.message || err}. Utilizing theme fallback.`
          );

          if (hasEventTheme) {
            const themedCount =
              themeOptions?.themeEvery !== false
                ? targetCount
                : Math.ceil(targetCount / 2);
            const generalCount = targetCount - themedCount;
            const themedFallbacks = [
              `{subject} celebrating ${eventTheme} with a big grin, bold caption "LET'S GO"`,
              `{subject} immersed in ${eventTheme} with wide-eyed excitement, bold caption "TOP TIER"`,
              `{subject} rocking ${eventTheme} style with a confident smirk, bold caption "NAILED IT"`,
              `{subject} enjoying ${eventTheme} with an authentic big laugh, bold caption "PURE JOY"`,
              `{subject} giving double thumbs-up in the spirit of ${eventTheme}, bold caption "10/10"`,
              `{subject} holding a trophy for ${eventTheme} with a proud smile, bold caption "CHEF'S KISS"`,
              `{subject} striking an epic victory pose at ${eventTheme}, bold caption "UNSTOPPABLE"`,
              `{subject} in a funny ${eventTheme} moment clutching a celebratory drink, bold caption "FUEL UP"`,
            ];
            const generalFallbacks = [
              '{subject} clutching a giant overflowing coffee mug with wide-eyed caffeine energy, bold caption "NEED COFFEE"',
              '{subject} doing a dramatic mic drop with a confident smirk and sparkles, bold caption "NAILED IT"',
              '{subject} giving a raised-eyebrow side-eye while holding a giant magnifying glass, bold caption "SUSPICIOUS"',
              '{subject} with an authentic big laugh surrounded by celebratory confetti and party horn, bold caption "PURE JOY"',
              '{subject} doing a proud grin with double thumbs-up and starburst sparkles, bold caption "10/10"',
              '{subject} with a dramatic gasp and hands on cheeks in comic disbelief, bold caption "NO WAY"',
              '{subject} powering up with glowing electric aura and determined grin, bold caption "UNSTOPPABLE"',
              `{subject} relaxing with a peaceful proud smile holding a golden winner trophy, bold caption "CHEF'S KISS"`,
            ];
            const combined: string[] = [];
            for (let i = 0; i < themedCount; i++) {
              combined.push(themedFallbacks[i % themedFallbacks.length]);
            }
            for (let i = 0; i < generalCount; i++) {
              combined.push(generalFallbacks[i % generalFallbacks.length]);
            }
            for (let i = combined.length - 1; i > 0; i--) {
              const j = Math.floor(Math.random() * (i + 1));
              [combined[i], combined[j]] = [combined[j], combined[i]];
            }
            rawConcepts = combined.slice(0, targetCount);
          } else {
            const pool = [
              ...(mode === 'tv'
                ? tvPrompts && tvPrompts.length > 0
                  ? tvPrompts
                  : []
                : individualPrompts && individualPrompts.length > 0
                ? individualPrompts
                : DEFAULT_INDIVIDUAL_PROMPTS),
            ];
            for (let i = pool.length - 1; i > 0; i--) {
              const j = Math.floor(Math.random() * (i + 1));
              [pool[i], pool[j]] = [pool[j], pool[i]];
            }
            for (let i = 0; i < targetCount; i++) {
              let item = pool[i % pool.length];
              if (
                cleanName &&
                !item.toLowerCase().includes(cleanName.toLowerCase())
              ) {
                item = `${item} with a banner displaying "${cleanName}"`;
              }
              rawConcepts.push(item);
            }
          }
        }
      }

      const finalPrompts: string[] = [];
      const getStyleGuidance = (idx: number) =>
        STYLE_GUIDANCE_LIST[idx % STYLE_GUIDANCE_LIST.length];

      for (let i = 0; i < targetCount; i++) {
        let concept = rawConcepts[i] || 'A custom sticker featuring {subject}';
        const subjectPhrase =
          mode === 'tv'
            ? 'the exact person on TV, maintaining their exact facial likeness'
            : 'the exact person in the attached photo, maintaining their exact facial likeness';

        if (!concept.includes('{subject}')) {
          concept = `${concept} featuring {subject}`;
        }

        const expanded = concept
          .replace(/{subject}/g, subjectPhrase)
          .replace(/{name}/g, cleanName || 'the person');

        let nameDirective = '';
        if (
          cleanName &&
          !expanded.toLowerCase().includes(cleanName.toLowerCase())
        ) {
          nameDirective = `. VISUAL NAME REQUIREMENT: Include the name "${cleanName}" as small secondary text combined with the caption (or on its own if there is no caption), never as a second separate banner.`;
        }

        const styleGuidance = getStyleGuidance(i);
        finalPrompts.push(
          `${expanded}${nameDirective}. Style Guidance: ${styleGuidance}. CRITICAL: Ensure the subject's face is clearly visible and closely matches the person in the input image.`
        );
      }

      setCurrentPrompts(
        countOverride
          ? (prev) => [...finalPrompts, ...prev].slice(0, 50)
          : finalPrompts
      );

      addVerboseLog(
        `Initialized sticker generation pipeline for guest (Mode: ${mode})`
      );
      addVerboseLog(
        'Compressing and optimizing original camera photo capture locally...'
      );
      updateStickerProgress(0, {
        status: 'uploading',
        progressText: 'Compressing...',
      });

      const optimizedPhoto = await optimizeCaptureImage(sourcePhoto);
      if (isCancelled()) return;
      addVerboseLog(
        'Local photo optimization complete (Width/Height scaled to max 768px).'
      );

      let photoToken: string | null = null;
      try {
        addVerboseLog(
          'Staging photo to server for rapid concurrent generation...'
        );
        const stageRes = await fetchWithAuth('/api/stage-photo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageBase64: optimizedPhoto }),
        });
        if (stageRes.ok) {
          const stageBody = await stageRes.json();
          if (stageBody.photoToken) {
            photoToken = stageBody.photoToken;
            addVerboseLog('Photo staged successfully.');
          }
        }
      } catch (stageErr) {
        console.warn(
          'Failed to stage photo, falling back to direct upload:',
          stageErr
        );
      }

      addVerboseLog(`Staging all ${targetCount} sticker generation targets...`);
      const cardTitles = finalPrompts.map((fullPrompt, idx) => {
        const raw = rawConcepts[idx] || fullPrompt;
        const meta = extractPromptMeta(raw);
        return `${meta.title} ${meta.emoji}`;
      });

      finalPrompts.forEach((_, idx) => {
        updateStickerProgress(idx + 1, {
          id: idx + 1,
          theme: cardTitles[idx],
          status: 'pending',
          progressText: 'Pending',
        });
      });

      let completedStickers: string[] = [];

      try {
        addVerboseLog('Generating stickers via secure server endpoint...');
        updateStickerProgress(0, {
          status: 'completed',
          progressText: 'Direct Match',
        });

        const limit = createConcurrencyLimiter(Math.max(8, finalPrompts.length));
        const outcomes: Array<
          | { status: 'fulfilled'; value: string }
          | { status: 'rejected'; reason: any }
        > = [];

        const rawPhotoBase64 = optimizedPhoto.includes('base64,')
          ? optimizedPhoto.split('base64,')[1]
          : optimizedPhoto;

        const tasks = finalPrompts.map((fullPrompt, idx) =>
          limit(async () => {
            try {
              if (isCancelled()) return;
              updateStickerProgress(idx + 1, {
                status: 'processing',
                progressText: 'Generating',
              });
              addVerboseLog(`[Sticker ${idx + 1}] Requesting server generation...`);

              const generatedPngBase64 = await withRetry(
                async () => {
                  if (isCancelled()) throw new Error('Aborted');
                  const reqBody: Record<string, unknown> = {
                    prompt: fullPrompt,
                    model: aiModel,
                    userName: cleanName,
                    includeName: !!includeName,
                    mode,
                    boothId: boothId || undefined,
                  };
                  if (photoToken) {
                    reqBody.photoToken = photoToken;
                  } else {
                    reqBody.imageBase64 = rawPhotoBase64;
                  }

                  const res = await fetchWithAuth('/api/generate-sticker', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(reqBody),
                  });

                  if (isCancelled()) throw new Error('Aborted');

                  if (!res.ok) {
                    const errBody = await res.json().catch(() => ({}));
                    const err: any = new Error(
                      errBody.error || `Server generation failed (${res.status})`
                    );
                    err.status = res.status;
                    err.limiter = !!errBody.limiter;
                    err.isRateLimit = !!(
                      errBody.isRateLimit || res.status === 429
                    );
                    throw err;
                  }

                  const data = await res.json();
                  if (!data.imageBase64) {
                    throw new Error('No image data returned from server.');
                  }
                  return data.imageBase64 as string;
                },
                1,
                800,
                (attempt, retryErr) => {
                  if (!isCancelled()) {
                    addVerboseLog(
                      `[Sticker ${idx + 1}] Server generation retry ${attempt}/2: ${
                        retryErr?.message || retryErr
                      }`
                    );
                    updateStickerProgress(idx + 1, {
                      status: 'retrying',
                      progressText: `Retry ${attempt}/2...`,
                    });
                  }
                }
              );

              if (isCancelled()) return;
              addVerboseLog(`[Sticker ${idx + 1}] Received response from server!`);

              const rawDataUrl = `data:image/png;base64,${generatedPngBase64}`;
              addVerboseLog(
                `[Sticker ${idx + 1}] Image generated. Starting background chroma-key extraction...`
              );
              updateStickerProgress(idx + 1, {
                status: 'refining',
                progressText: 'Cleaning up',
              });

              const transparentDataUrl = await processGreenScreen(rawDataUrl);
              if (isCancelled()) return;

              updateStickerProgress(idx + 1, {
                status: 'completed',
                progressText: 'Ready!',
                stickerUrl: transparentDataUrl,
              });
              addVerboseLog(`[Sticker ${idx + 1}] Chroma-key extraction ready.`);

              if (!isCancelled()) {
                trackMetric('sticker_generated_ok', boothId);
                setFinalStickerUrls((prev) => [...prev, transparentDataUrl]);
                addToStickerHistory([transparentDataUrl], false);
                if (!navigatedToSuccess && appStateRef.current === 'LOADING') {
                  navigatedToSuccess = true;
                  setAppState('SUCCESS');
                }
              }

              outcomes[idx] = { status: 'fulfilled', value: transparentDataUrl };
              return transparentDataUrl;
            } catch (err: any) {
              if (isCancelled()) return;
              const msg = err?.message || String(err);
              if (msg !== 'Aborted') {
                trackMetric('sticker_generated_fail', boothId);
                addVerboseLog(`[Sticker ${idx + 1}] Error: ${msg}`);
                console.warn(`[Sticker ${idx + 1}] failed to render: ${msg}`);
                removeStickerProgress(idx + 1);
              }
              outcomes[idx] = { status: 'rejected', reason: err };
              throw err;
            }
          })
        );

        await Promise.allSettled(tasks);
        if (isCancelled()) return;

        completedStickers = outcomes
          .filter(
            (o): o is { status: 'fulfilled'; value: string } =>
              !!o && o.status === 'fulfilled'
          )
          .map((o) => o.value);

        if (completedStickers.length === 0) {
          const firstFailure = outcomes.find(
            (o): o is { status: 'rejected'; reason: any } =>
              !!o && o.status === 'rejected'
          )?.reason;
          throw (
            firstFailure ||
            new Error('Could not generate stickers. Please try again.')
          );
        }

        if (
          !isCancelled() &&
          hadNoSelectedStickers &&
          completedStickers.length > 0
        ) {
          setSelectedStickerUrls(completedStickers.slice(0, 8));
        }

        if (!navigatedToSuccess && appStateRef.current === 'LOADING') {
          navigatedToSuccess = true;
          setAppState('SUCCESS');
        }
      } catch (err: any) {
        if (isCancelled()) return;
        if (err?.isRateLimit || err?.status === 429 || err?.limiter) {
          trackMetric('generate_error_rate_limit', boothId);
        }
        console.warn('Generation failed:', err);
        addVerboseLog(`Generation error: ${err.message || err}.`);
        throw err;
      } finally {
        if (!isCancelled()) {
          setIsGenerating(false);
        }
      }

      if (isCancelled()) return;

      addVerboseLog(
        `All ${completedStickers.length} personalized transparent stickers generated! Composing high-fidelity ${layoutType} print sheet...`
      );
      setGenerationProgress('Stickers ready!');

      (async () => {
        try {
          const n = completedStickers.length;
          const totalSlots = layoutType === 'grid2x3' ? 6 : 8;
          const quantities = Array.from({ length: n }, () =>
            Math.max(1, Math.floor(totalSlots / n))
          );
          while (
            quantities.reduce((a, b) => a + b, 0) < totalSlots &&
            quantities.length > 0
          ) {
            quantities[0]++;
          }
          setStickerQuantities(quantities);

          const sheetNum = Math.floor(Math.random() * 1000000);
          const expanded = getInterleavedStickers(
            completedStickers,
            quantities,
            totalSlots
          );
          const sheetUrl = await assemblePrintSheetClient(
            expanded,
            layoutType,
            customTemplateUrl,
            eventName,
            sheetNum
          );

          if (!isCancelled()) {
            setPrintSheetUrl(sheetUrl);
            addSheetToHistory(
              sheetUrl,
              userName ? `${userName}'s Sheet` : undefined
            );
          }
        } catch (sheetErr) {
          console.error('Print sheet assembly failed:', sheetErr);
        }
      })();
    } catch (err: any) {
      if (isCancelled()) return;
      console.error('Sticker generation error:', err);
      setErrorMessage(
        err?.message ||
          'Sticker generation could not be completed. Please try again.'
      );
      if (
        inPlace ||
        (finalStickerUrls && finalStickerUrls.length > 0) ||
        (stickerHistory && stickerHistory.length > 0)
      ) {
        setAppState('SUCCESS');
      } else {
        setAppState('ERROR');
      }
    } finally {
      if (!isCancelled()) {
        setIsGenerating(false);
      }
    }
  };

  const proceedWithReadyStickers = async () => {
    bumpGenerationRunId();
    const readyRows = stickerProgress.filter(
      (row) => row.id > 0 && row.status === 'completed' && row.stickerUrl
    );
    if (readyRows.length === 0) {
      addVerboseLog(
        '[Fallback Process] Cannot proceed because no stickers are completed/ready yet.'
      );
      return;
    }

    addVerboseLog(
      `[Fallback Process] Operator initiated early completion. Carriage of ${readyRows.length} ready stickers!`
    );
    setGenerationProgress('Assembling sticker sheet with completed assets...');

    const urls = readyRows.map((row) => row.stickerUrl!);
    setFinalStickerUrls(urls);
    addToStickerHistory(urls);

    const totalSlots = layoutType === 'grid2x3' ? 6 : 8;
    const count = urls.length;
    const quantities = Array(count).fill(0);
    for (let i = 0; i < totalSlots; i++) {
      quantities[i % count]++;
    }
    setStickerQuantities(quantities);

    const sheetNum = Math.floor(Math.random() * 1000000);
    try {
      const expanded = getInterleavedStickers(urls, quantities, totalSlots);
      const sheetUrl = await assemblePrintSheetClient(
        expanded,
        layoutType,
        customTemplateUrl,
        eventName,
        sheetNum
      );
      setPrintSheetUrl(sheetUrl);
      addSheetToHistory(sheetUrl, userName ? `${userName}'s Sheet` : undefined);
      addVerboseLog(
        `[Fallback Process] Print sheet composed successfully with ${urls.length} different stickers.`
      );
    } catch (err: any) {
      console.error('Fallback sheet composition failed:', err);
      addVerboseLog(
        `[Fallback Process] Assembly error: ${err?.message || err}`
      );
    }

    setGenerationProgress('Stickers ready!');
    setAppState('SUCCESS');
  };

  const cancelGeneration = useCallback(() => {
    bumpGenerationRunId();
  }, []);

  return {
    handleGenerate,
    proceedWithReadyStickers,
    cancelGeneration,
  };
}
