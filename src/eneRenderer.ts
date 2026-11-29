import { getActiveLocale } from './i18n';
import deskPortrait from './assets/ene/ene_desk_portrait.png';
import liftedUrl from './assets/ene/ene_lifted.png';
import restSitUrl from './assets/ene/ene_rest_sit.png';
import restSitBlinkUrl from './assets/ene/ene_rest_sit_blink.png';
import restProneUrl from './assets/ene/ene_rest_prone.png';
import restProneBlinkUrl from './assets/ene/ene_rest_prone_blink.png';
import peekLeftUrl from './assets/ene/ene_peek_left.png';
import peekRightUrl from './assets/ene/ene_peek_right.png';
import type { DaFeiYuLayout } from './dafeiyuRenderer';

export type EneRestStage = 'none' | 'sit' | 'prone';

export interface EneStateExtras {
  isDragging: boolean;
  scruffAmount: number;
  scruffSwing: number;
  dragVelY: number;
  dizzyAmount: number;
  dizzyPhase: number;
  musicActive: boolean;
  musicPaused?: boolean;
  musicPlayer: string | null;
  musicTitle?: string | null;
  idleSeconds?: number;
  forceSleep?: boolean;
  peekEdge: 'none' | 'left' | 'right';
}

interface HandState {
  x: number;
  y: number;
  tx: number;
  ty: number;
  lastAt: number;
  squash: number;
  heldVks: Set<number>;
}

interface CyberRipple {
  x: number;
  y: number;
  r: number;
  life: number;
}

interface EneParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  kind: 'sparkle' | 'note' | 'zzz' | 'cyber';
  glyph: string;
}

/** Idle thresholds for multi-stage Keyboard Rest Mode */
const REST_SIT_AFTER_SEC = 22;
const REST_PRONE_AFTER_SEC = 58;

function resolveEneMetrics(layout: DaFeiYuLayout) {
  const id = layout.keyboardLayout ?? (layout.is108 ? '108' : '65');
  if (id === '108') {
    return {
      charX: 274,
      topY: 130,
      drawW: 392,
      mouseShiftTyping: -68,
      mouseShiftIdle: -92,
      typingShiftAmp: 15,
      maxMouseReach: 112,
    };
  }
  if (id === '98') {
    return {
      charX: 238,
      topY: 130,
      drawW: 388,
      mouseShiftTyping: -48,
      mouseShiftIdle: -66,
      typingShiftAmp: 13,
      maxMouseReach: 108,
    };
  }
  return {
    charX: 212,
    topY: 132,
    drawW: 384,
    mouseShiftTyping: -34,
    mouseShiftIdle: -38,
    typingShiftAmp: 12,
    maxMouseReach: 104,
  };
}

const englishLines: Record<string, string> = {
  '嗯？这次是有事，还是又想戳我？': 'Need me, or just poking?',
  '喂——别老戳奇奇怪怪的地方啊！': 'Hey, that tickles!',
  '我在呢，你想好了再叫我♪': 'Right here when you need me ♪',
  '你在发呆？那我先坐键盘上歇会儿咯。': 'Saving you a seat.',
  '先停一会儿吧，我们不用跟时钟比赛……': 'Time for a breather…',
  '喂——挪位置可以，先打个招呼啊！': 'Hey! Where are we going?',
  '知道就好……倒也不用突然这么认真。': 'Okay, okay. You got me.',
  '哼哼，偶尔被主人夸一下也不错啦♪': 'I could get used to this ♪',
  '好了，先检查一遍，再夸我也来得及！': 'One last check first!',
  '手速全开！蓝色电子形态同步加速中 ⚡': 'Keeping up with you ⚡',
};

export class EneCatgirlRenderer {
  private sprites: {
    deskIdle: HTMLImageElement;


    lifted: HTMLImageElement;
    restSit: HTMLImageElement;
    restSitBlink: HTMLImageElement;
    restProne: HTMLImageElement;
    restProneBlink: HTMLImageElement;
    peekLeft: HTMLImageElement;
    peekRight: HTMLImageElement;
  } | null = null;

  private lastKeyAt = -10000;
  private lastKeyGazeAt = -10000;
  private lastKeyPtX = 210;
  private lastKeyPtY = 350;
  private lastMouseClickAt = -10000;
  private keyTimes: number[] = [];
  private typingHeat = 0;
  private blushLevel = 0;
  private moodTier: 0 | 1 | 2 = 0;
  private moodChangedAt = -10000;
  private nextBlinkAt = performance.now() + 3200 + Math.random() * 2400;
  private blinkUntil = 0;
  private waveUntil = -10000;

  private bodyShiftX = 0;
  private bodyShiftVel = 0;
  private bodyShiftTarget = 0;
  private bodyTilt = 0;
  private bodyTiltVel = 0;
  private bodyTiltTarget = 0;
  private bodyDiveY = 0;
  private gazeX = 0;
  private gazeY = 0;
  private bodyBob = 0;
  private landingSquash = 0;
  private landingSquashVel = 0;
  private prevScruff = 0;

  private restStage: EneRestStage = 'none';
  private restTransitionT = 1;
  private lastZzzAt = -10000;
  private lastCyberParticleAt = -10000;

  private musicPhase = 0;
  private musicGlow = 0;
  private pausedStandbyGlow = 0;
  private lastMusicNoteAt = -10000;
  private lastShownTrackTitle = '';
  private trackBannerUntil = -10000;
  private trackBannerText = '';

  // Canonical ENE dialogue bubble (`ENE-角色设定与视觉基线-v0.1.md`)
  private speechText = '';
  private speechUntil = -10000;
  private lastSpeechKind = '';
  private lastSpeechAt = -10000;
  private shyLineIdx = 0;
  private pokeLineIdx = 0;

  private leftHand: HandState = {
    x: 176,
    y: 322,
    tx: 176,
    ty: 322,
    lastAt: -10000,
    squash: 0,
    heldVks: new Set<number>(),
  };

  private rightHand: HandState = {
    x: 262,
    y: 322,
    tx: 262,
    ty: 322,
    lastAt: -10000,
    squash: 0,
    heldVks: new Set<number>(),
  };

  private remotePulse = {
    slapAt: -10000,
    releaseAt: -10000,
    heldVks: new Set<number>(),
  };

  private ripples: CyberRipple[] = [];
  private particles: EneParticle[] = [];

  private ensureSprites() {
    if (!this.sprites) {
      const mk = (src: string) => {
        const img = new Image();
        img.decoding = 'async';
        img.src = src;
        return img;
      };
      this.sprites = {
        deskIdle: mk(deskPortrait),


        lifted: mk(liftedUrl),
        restSit: mk(restSitUrl),
        restSitBlink: mk(restSitBlinkUrl),
        restProne: mk(restProneUrl),
        restProneBlink: mk(restProneBlinkUrl),
        peekLeft: mk(peekLeftUrl),
        peekRight: mk(peekRightUrl),
      };
    }
    return this.sprites;
  }

  public releaseSprites(): void {
    if (this.sprites) {
      for (const img of Object.values(this.sprites)) {
        img.src = '';
      }
      this.sprites = null;
    }
  }

  public getRestStage(): EneRestStage {
    return this.restStage;
  }

  private showSpeech(kind: string, text: string, now: number, durationMs = 2800, minCooldownMs = 3200): void {
    if (this.lastSpeechKind === kind && now - this.lastSpeechAt < minCooldownMs) return;
    this.lastSpeechKind = kind;
    this.lastSpeechAt = now;
    this.speechText = getActiveLocale() === 'en-US' ? (englishLines[text] ?? text) : text;
    this.speechUntil = now + durationMs;
  }

  public triggerEarFlick(): void {
    const now = performance.now();
    this.blinkUntil = Math.max(this.blinkUntil, now + 260);
    this.waveUntil = Math.max(this.waveUntil, now + 1800);
    this.bodyBob = Math.min(1.5, this.bodyBob + 0.6);
    this.blushLevel = Math.min(1, this.blushLevel + 0.5);
    const lines = [
      '嗯？这次是有事，还是又想戳我？',
      '喂——别老戳奇奇怪怪的地方啊！',
      '我在呢，你想好了再叫我♪',
    ];
    this.showSpeech('poke', lines[this.pokeLineIdx++ % lines.length], now, 2600, 1200);
  }

  public onPrivacyModeChanged(active: boolean): void {
    if (active) {
      this.leftHand.heldVks.clear();
      this.rightHand.heldVks.clear();
      this.remotePulse.heldVks.clear();
      this.ripples.length = 0;
      if (this.restStage !== 'none') {
        this.setRestStage('none', performance.now());
      }
    }
  }

  public onPrivacyTyping(now = performance.now()): void {
    this.lastKeyAt = now;
    if (this.restStage !== 'none') {
      this.setRestStage('none', now);
    }
    this.bodyBob = Math.min(1.4, this.bodyBob + 0.35);
    this.leftHand.squash = 0.32;
    this.rightHand.squash = 0.32;
  }

  public resetLeftHandForMouse(now = performance.now()): void {
    this.leftHand.heldVks.clear();
    this.leftHand.lastAt = -10000;
    if (this.restStage !== 'none') {
      this.setRestStage('none', now);
    }
  }

  public onMouseAction(now = performance.now()): void {
    this.lastMouseClickAt = now;
    this.leftHand.squash = 0.72;
    if (this.restStage !== 'none') {
      this.setRestStage('none', now);
    }
  }

  public getHandBusyState(now = performance.now()): {
    leftHeld: number;
    rightHeld: number;
    leftBusy: boolean;
    rightBusy: boolean;
  } {
    const leftHeld = this.leftHand.heldVks.size;
    const rightHeld = this.rightHand.heldVks.size;
    return {
      leftHeld,
      rightHeld,
      leftBusy: leftHeld > 0 || now - this.leftHand.lastAt < 250,
      rightBusy: rightHeld > 0 || now - this.rightHand.lastAt < 250,
    };
  }

  /** Canonical ENE has no cat tail. */
  public getTailCurvePoints(): Array<{ x: number; y: number }> {
    return [];
  }

  public triggerTailPreview(
    targetPt: { x: number; y: number },
    _layout: DaFeiYuLayout,
    now = performance.now(),
  ): void {
    this.remotePulse.slapAt = now;
    this.remotePulse.releaseAt = now + 260;
    this.spawnRipple(targetPt.x, targetPt.y);
  }

  private setRestStage(next: EneRestStage, now: number): void {
    if (this.restStage === next) return;
    this.restStage = next;
    this.restTransitionT = 0;
    this.landingSquashVel += next === 'none' ? -4.2 : 3.8;
    if (next === 'sit') {
      this.showSpeech('rest_sit', '你在发呆？那我先坐键盘上歇会儿咯。', now, 3000, 8000);
    } else if (next === 'prone') {
      this.showSpeech('rest_prone', '先停一会儿吧，我们不用跟时钟比赛……', now, 3200, 10000);
    }
  }

  public onKeyDown(
    vk: number,
    targetPt: { x: number; y: number },
    layout: DaFeiYuLayout,
    repeat = false,
    useTail = false,
  ): void {
    const now = performance.now();
    this.lastKeyAt = now;
    if (this.restStage !== 'none') {
      this.setRestStage('none', now);
    }
    if (!repeat) {
      this.lastKeyGazeAt = now;
      this.lastKeyPtX = targetPt.x;
      this.lastKeyPtY = targetPt.y;
    }

    if (layout.privacyMode) {
      if (!repeat) {
        this.bodyBob = Math.min(1.4, this.bodyBob + 0.35);
        this.leftHand.squash = 0.28;
        this.rightHand.squash = 0.28;
      }
      return;
    }

    if (!repeat) {
      this.keyTimes.push(now);
      while (this.keyTimes.length > 0 && now - this.keyTimes[0] > 2000) {
        this.keyTimes.shift();
      }
      this.bodyBob = Math.min(1.5, this.bodyBob + 0.52);
    }

    if (useTail) {
      const wasHeld = this.remotePulse.heldVks.has(vk);
      this.remotePulse.heldVks.add(vk);
      if (!repeat || !wasHeld) {
        this.remotePulse.slapAt = now;
        this.spawnRipple(targetPt.x, targetPt.y);
      }
    }

    // Even when `useTail` is flagged by the cat engine, ENE uses her nearest human hand so both hands type naturally!
    const mouseBusy =
      layout.mouseLeft || layout.mouseRight || now - layout.mouseActiveAt < 900;
    const isLeft = !mouseBusy && targetPt.x < layout.kbCenterX - 6;
    const hand = isLeft ? this.leftHand : this.rightHand;
    const wasHeld = hand.heldVks.has(vk);
    hand.heldVks.add(vk);
    hand.tx = targetPt.x;
    hand.ty = targetPt.y;
    hand.lastAt = now;
    if (!repeat || !wasHeld) {
      hand.squash = 1.0;
      this.spawnRipple(targetPt.x, targetPt.y);
    }

    const metrics = resolveEneMetrics(layout);
    const baseOffset = mouseBusy ? metrics.mouseShiftTyping : 0;
    const normX = Math.max(
      -1,
      Math.min(1, (targetPt.x - layout.kbCenterX) / (layout.kbWidth * 0.45)),
    );
    this.bodyShiftTarget = baseOffset + normX * metrics.typingShiftAmp;
    this.bodyTiltTarget = (mouseBusy ? -0.045 : 0) + normX * 0.048;
  }

  public onKeyUp(vk: number): void {
    const now = performance.now();
    this.leftHand.heldVks.delete(vk);
    this.rightHand.heldVks.delete(vk);
    if (this.remotePulse.heldVks.delete(vk) && this.remotePulse.heldVks.size === 0) {
      this.remotePulse.releaseAt = now;
    }
  }

  private spawnRipple(x: number, y: number): void {
    if (this.ripples.length >= 6) this.ripples.shift();
    this.ripples.push({ x, y, r: 2.5, life: 1.0 });
  }

  public update(
    dt: number,
    now: number,
    layout: DaFeiYuLayout,
    extras: EneStateExtras,
  ): void {
    this.ensureSprites();
    const metrics = resolveEneMetrics(layout);
    const desk = this.deskFrame(layout);
    const target = now - this.lastKeyGazeAt < 180
      ? { x: this.lastKeyPtX, y: this.lastKeyPtY } : layout.cursor;
    const follow = 1 - Math.exp(-18 * dt);
    const dx = target ? (target.x - desk.x - desk.size * 0.5) / 110 : 0;
    const dy = target ? (target.y - desk.y - desk.size * 0.35) / 100 : 0;
    this.gazeX += (Math.max(-1, Math.min(1, dx)) - this.gazeX) * follow;
    this.gazeY += (Math.max(-1, Math.min(1, dy)) - this.gazeY) * follow;
    this.leftHand.squash *= Math.exp(-13 * dt);
    this.rightHand.squash *= Math.exp(-13 * dt);

    while (this.keyTimes.length > 0 && now - this.keyTimes[0] > 2000) {
      this.keyTimes.shift();
    }
    const kps = this.keyTimes.length / 2;
    const targetHeat = Math.min(1, kps / 7.2);
    this.typingHeat +=
      (targetHeat - this.typingHeat) * (1 - Math.exp(-(targetHeat > this.typingHeat ? 7 : 2.5) * dt));

    const scruff = Math.max(0, Math.min(1.15, extras.scruffAmount));
    if (this.prevScruff <= 0.18 && scruff > 0.24) {
      this.showSpeech('drag', '喂——挪位置可以，先打个招呼啊！', now, 2500, 4500);
    }
    if (this.prevScruff > 0.25 && scruff <= 0.05) {
      this.landingSquashVel += 6.2 * Math.min(1, this.prevScruff);
    }
    this.prevScruff = scruff;

    const sqAcc = -this.landingSquash * 175 - this.landingSquashVel * 15;
    this.landingSquashVel += sqAcc * dt;
    this.landingSquash += this.landingSquashVel * dt;

    const isHappy = !layout.privacyMode && layout.petEnergy > 0.25;
    if (isHappy && layout.petEnergy > 0.42) {
      this.waveUntil = Math.max(this.waveUntil, now + 900);
      const shyLines = [
        '知道就好……倒也不用突然这么认真。',
        '哼哼，偶尔被主人夸一下也不错啦♪',
        '好了，先检查一遍，再夸我也来得及！',
      ];
      this.showSpeech('pet', shyLines[this.shyLineIdx % shyLines.length], now, 2800, 4800);
      if (now - this.lastSpeechAt < 50) this.shyLineIdx++;
    }

    // High-speed typing Cyber Overdrive (`>5.2 keys/s`)
    if (this.typingHeat > 0.68 && scruff < 0.1 && !layout.privacyMode) {
      this.showSpeech('overdrive', '手速全开！蓝色电子形态同步加速中 ⚡', now, 2400, 9000);
      if (now - this.lastCyberParticleAt > 240 && this.particles.length < 14) {
        this.lastCyberParticleAt = now;
        const glyphs = ['0', '1', '✦', '◇'];
        const side = Math.random() > 0.5 ? 1 : -1;
        this.particles.push({
          x: metrics.charX + this.bodyShiftX + side * (44 + Math.random() * 42),
          y: metrics.topY + 110 + Math.random() * 35,
          vx: side * (0.2 + Math.random() * 0.25),
          vy: -0.75 - Math.random() * 0.4,
          life: 1.0,
          kind: 'cyber',
          glyph: glyphs[Math.floor(Math.random() * glyphs.length)],
        });
      }
    }

    const blushTarget = Math.min(1, this.typingHeat * 0.65 + layout.petEnergy * 1.15);
    this.blushLevel += (blushTarget - this.blushLevel) * (1 - Math.exp(-5 * dt));

    const isPeeking = (layout.peekAmount ?? 0) > 0.22;
    const isTyping =
      !layout.privacyMode &&
      !isPeeking &&
      scruff < 0.1 &&
      (now - this.lastKeyAt < 500 ||
        this.leftHand.heldVks.size > 0 ||
        this.rightHand.heldVks.size > 0 ||
        this.remotePulse.heldVks.size > 0);
    const mouseMode =
      !layout.privacyMode &&
      !isPeeking &&
      scruff < 0.1 &&
      (layout.mouseLeft || layout.mouseRight || now - layout.mouseActiveAt < 900);

    const isActivelyPlaying = extras.musicActive && !extras.musicPaused && !layout.privacyMode;
    const idleSec = extras.idleSeconds ?? 0;
    const allowRest =
      !isTyping &&
      !mouseMode &&
      !layout.privacyMode &&
      !isPeeking &&
      scruff < 0.08 &&
      !extras.isDragging &&
      layout.petEnergy < 0.18 &&
      now >= this.waveUntil;

    let desiredRest: EneRestStage = 'none';
    if (allowRest && (extras.forceSleep || !isActivelyPlaying)) {
      if (extras.forceSleep || idleSec >= REST_PRONE_AFTER_SEC) {
        desiredRest = 'prone';
      } else if (idleSec >= REST_SIT_AFTER_SEC) {
        desiredRest = 'sit';
      }
    }
    if (desiredRest !== this.restStage) {
      this.setRestStage(desiredRest, now);
    }
    if (this.restTransitionT < 1) {
      this.restTransitionT = Math.min(1, this.restTransitionT + dt * 3.8);
    }

    const isPausedAppOpen = Boolean(extras.musicPaused) && !extras.musicActive && !layout.privacyMode;
    const targetMusic = isActivelyPlaying ? 1 : 0;
    this.musicGlow += (targetMusic - this.musicGlow) * (1 - Math.exp(-5.0 * dt));
    this.pausedStandbyGlow +=
      ((isPausedAppOpen ? 1 : 0) - this.pausedStandbyGlow) * (1 - Math.exp(-4.0 * dt));

    if (isActivelyPlaying && extras.musicTitle && extras.musicTitle !== this.lastShownTrackTitle) {
      this.lastShownTrackTitle = extras.musicTitle;
      this.trackBannerText = `♪ ${extras.musicTitle}`;
      this.trackBannerUntil = now + 3800;
    } else if (!isActivelyPlaying && !isPausedAppOpen) {
      this.lastShownTrackTitle = '';
    }

    if (this.musicGlow > 0.02) {
      this.musicPhase = (this.musicPhase + dt * 6.07) % (Math.PI * 2);
      if (now - this.lastMusicNoteAt > 620 && scruff < 0.3 && !isPeeking && this.restStage !== 'prone') {
        this.lastMusicNoteAt = now;
        if (this.particles.length < 12) {
          const glyphs = ['♪', '♫'];
          const side = Math.random() > 0.5 ? 1 : -1;
          const baseY = this.restStage === 'sit' ? layout.kbCenterY - 95 : metrics.topY + 65;
          this.particles.push({
            x: metrics.charX + this.bodyShiftX + side * (54 + Math.random() * 18),
            y: baseY + Math.random() * 16,
            vx: side * (0.28 + Math.random() * 0.25),
            vy: -0.62 - Math.random() * 0.3,
            life: 1.0,
            kind: 'note',
            glyph: glyphs[Math.floor(Math.random() * glyphs.length)],
          });
        }
      }
    }

    if (this.restStage === 'prone' && now - this.lastZzzAt > 1150 && scruff < 0.1) {
      this.lastZzzAt = now;
      if (this.particles.length < 10) {
        this.particles.push({
          x: layout.kbCenterX - 58 + (Math.random() - 0.5) * 14,
          y: layout.kbCenterY - 46,
          vx: -0.18 - Math.random() * 0.16,
          vy: -0.45 - Math.random() * 0.2,
          life: 1.0,
          kind: 'zzz',
          glyph: Math.random() > 0.45 ? 'zZz' : 'Z',
        });
      }
    }

    let desiredTier: 0 | 1 | 2 = 0;
    if (this.moodTier === 0) {
      if (this.typingHeat > 0.58) desiredTier = 2;
      else if (this.typingHeat > 0.25) desiredTier = 1;
    } else if (this.moodTier === 1) {
      if (this.typingHeat > 0.62) desiredTier = 2;
      else if (this.typingHeat < 0.14) desiredTier = 0;
      else desiredTier = 1;
    } else {
      if (this.typingHeat < 0.40) desiredTier = 1;
      else desiredTier = 2;
    }
    if (desiredTier !== this.moodTier && now - this.moodChangedAt > 420) {
      this.moodTier = desiredTier;
      this.moodChangedAt = now;
    }

    if (now >= this.nextBlinkAt) {
      this.blinkUntil = now + 145;
      this.nextBlinkAt = now + 2600 + Math.random() * 3000;
    }

    this.bodyBob *= Math.exp(-13 * dt);

    const musicSway =
      this.musicGlow > 0.04 && this.restStage !== 'prone'
        ? Math.sin(this.musicPhase) * 0.036 * this.musicGlow
        : 0;

    if (scruff > 0.08) {
      this.bodyShiftTarget = 0;
      this.bodyTiltTarget = Math.max(-0.22, Math.min(0.22, -extras.scruffSwing * 0.10));
      this.bodyDiveY *= Math.exp(-12 * dt);
    } else if (isPeeking || this.restStage !== 'none') {
      this.bodyShiftTarget = 0;
      this.bodyTiltTarget = musicSway * 0.45 + Math.sin(now * 0.002) * 0.012;
      this.bodyDiveY *= Math.exp(-10 * dt);
    } else if (layout.privacyMode) {
      this.bodyShiftTarget = 0;
      this.bodyTiltTarget =
        Math.sin(now * 0.004) * 0.022 +
        (now - layout.privacyTypingAt < 240 ? Math.sin(now * 0.04) * 0.016 : 0);
      this.bodyDiveY *= Math.exp(-9 * dt);
    } else if (mouseMode) {
      this.bodyShiftTarget = metrics.mouseShiftIdle + (layout.mouseNX - 0.5) * 10;
      this.bodyTiltTarget = -0.055 + musicSway * 0.45;
      this.bodyDiveY += (4 - this.bodyDiveY) * (1 - Math.exp(-10 * dt));
    } else if (!isTyping) {
      this.bodyShiftTarget = this.musicGlow > 0.04 ? Math.sin(this.musicPhase) * 3.5 * this.musicGlow : 0;
      this.bodyTiltTarget = musicSway;
      this.bodyDiveY *= Math.exp(-9 * dt);
    } else {
      this.bodyTiltTarget += musicSway * 0.4;
      this.bodyDiveY *= Math.exp(-9 * dt);
    }

    const shiftAcc = (this.bodyShiftTarget - this.bodyShiftX) * 165 - this.bodyShiftVel * 18;
    this.bodyShiftVel += shiftAcc * dt;
    this.bodyShiftX += this.bodyShiftVel * dt;

    const tiltAcc = (this.bodyTiltTarget - this.bodyTilt) * 180 - this.bodyTiltVel * 17;
    this.bodyTiltVel += tiltAcc * dt;
    this.bodyTilt += this.bodyTiltVel * dt;

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.r += 42 * dt;
      rp.life -= 2.8 * dt;
      if (rp.life <= 0) this.ripples.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx + (p.kind === 'note' || p.kind === 'zzz' ? Math.sin(now * 0.005 + i) * 0.22 : 0);
      p.y += p.vy;
      p.life -= (p.kind === 'zzz' ? 0.009 : p.kind === 'note' ? 0.014 : 0.022) * (dt * 60);
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  private computeGeom(now: number, layout: DaFeiYuLayout, extras: EneStateExtras) {
    const metrics = resolveEneMetrics(layout);
    const scruff = Math.max(0, Math.min(1.12, extras.scruffAmount));
    const musicBounce =
      this.musicGlow > 0.04 && scruff < 0.15 && this.restStage === 'none'
        ? Math.abs(Math.sin(this.musicPhase)) * 2.8 * this.musicGlow
        : 0;
    const hopArc =
      this.restTransitionT < 1
        ? -Math.sin(this.restTransitionT * Math.PI) * 16
        : 0;
    const breath =
      Math.sin(now * 0.0029) * 1.6 +
      this.bodyBob * 3.0 +
      this.bodyDiveY -
      musicBounce +
      hopArc +
      this.landingSquash * 10;

    const liftRiseY = scruff * 64;
    const charCenterX = metrics.charX + this.bodyShiftX;
    const drawW = metrics.drawW * (1 - scruff * 0.04);
    const drawH = drawW * 1.5; // 600 x 900 (2:3)
    const topY = metrics.topY + breath - liftRiseY;
    // Pivot around her mid-chest at the keyboard top bezel (`y_norm = 0.34`, `y ≈ 328`)
    const pivotY = topY + drawH * 0.34;

    const spritePointToWorld = (normX: number, normY: number) => {
      const lx = (normX - 0.5) * drawW;
      const ly = (normY - 0.34) * drawH;
      const c = Math.cos(this.bodyTilt);
      const s = Math.sin(this.bodyTilt);
      return {
        x: charCenterX + lx * c - ly * s,
        y: pivotY + lx * s + ly * c,
      };
    };

    const isHappy = !layout.privacyMode && (layout.petEnergy > 0.25 || now < this.waveUntil);
    const mouseMode =
      !layout.privacyMode &&
      !isHappy &&
      (layout.mouseLeft || layout.mouseRight || now - layout.mouseActiveAt < 900);
    const leftTyping =
      !layout.privacyMode &&
      !mouseMode &&
      (now - this.leftHand.lastAt < 420 || this.leftHand.heldVks.size > 0);
    const rightTyping =
      !layout.privacyMode &&
      (now - this.rightHand.lastAt < 420 || this.rightHand.heldVks.size > 0);

    return {
      charCenterX,
      topY,
      drawW,
      drawH,
      pivotY,
      scruff,
      isHappy,
      mouseMode,
      leftTyping,
      rightTyping,
      spritePointToWorld,
    };
  }

  private drawHeadphoneMusicAura(
    ctx: CanvasRenderingContext2D,
    leftCup: { x: number; y: number },
    rightCup: { x: number; y: number },
    now: number,
  ): void {
    const overdriveGlow = Math.max(0, (this.typingHeat - 0.55) / 0.45);
    const activeGlow = Math.max(this.musicGlow, overdriveGlow * 0.75);
    if (activeGlow > 0.03) {
      const beat = 0.5 + 0.5 * Math.sin(this.musicGlow > 0.05 ? this.musicPhase * 2 : now * 0.018);
      for (const c of [leftCup, rightCup]) {
        ctx.save();
        ctx.translate(c.x, c.y);
        const alpha = activeGlow * (0.46 + beat * 0.34);
        const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 18 + beat * 5);
        glow.addColorStop(0, `rgba(56, 232, 255, ${alpha.toFixed(3)})`);
        glow.addColorStop(0.55, `rgba(10, 132, 255, ${(alpha * 0.42).toFixed(3)})`);
        glow.addColorStop(1, 'rgba(10, 132, 255, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.ellipse(0, 0, 12 + beat * 3.5, 18 + beat * 4.5, 0, 0, Math.PI * 2);
        ctx.fill();

        if (this.musicGlow > 0.03) {
          ctx.strokeStyle = `rgba(140, 248, 255, ${(this.musicGlow * 0.85).toFixed(3)})`;
          ctx.lineWidth = 2.0;
          ctx.lineCap = 'round';
          const side = c === leftCup ? -1 : 1;
          for (let b = 0; b < 3; b++) {
            const barWave = 0.3 + 0.7 * Math.abs(Math.sin(this.musicPhase * 2.4 + b * 1.1));
            const h = 3.5 + barWave * 8.5;
            const bx = side * (10 + b * 3.6);
            ctx.beginPath();
            ctx.moveTo(bx, h * 0.5);
            ctx.lineTo(bx, -h * 0.5);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
      return;
    }

    if (this.pausedStandbyGlow > 0.05) {
      const breathe = 0.42 + 0.22 * Math.sin(now * 0.0025);
      for (const c of [leftCup, rightCup]) {
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.fillStyle = `rgba(255, 204, 102, ${(this.pausedStandbyGlow * breathe).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(0, 2, 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  /**
   * Renders the "Pick Up & Stretch (`抱起拉长`)" physics using authentic `ene-hop.png` (`600x900`),
   * keeping her left (`x=0..226`) & right (`x=368..600`) wide bell sleeves intact while stretching
   * 16 curved slices of her central royal-blue zipper waist (`x=226..368, y=370..412`)!
   */
  private renderLiftedLongEne(
    ctx: CanvasRenderingContext2D,
    g: ReturnType<EneCatgirlRenderer['computeGeom']>,
    extras: EneStateExtras,
    now: number,
  ): void {
    const sprites = this.ensureSprites();
    const img = sprites.lifted;
    if (!img.complete || img.naturalWidth <= 0) return;

    const iw = img.naturalWidth;  // 600
    const ih = img.naturalHeight; // 900
    const scruff = Math.min(1.12, g.scruff);

    const dispW = 248;
    const dispH = dispW * (ih / iw); // 372
    const scale = dispW / iw;

    const velStretch = Math.max(-8, Math.min(22, -extras.dragVelY * 7.5));
    const stretchPx = Math.max(0, scruff * 44 + velStretch * Math.min(1, scruff));
    const swingAngle = Math.max(-0.34, Math.min(0.34, extras.scruffSwing * 0.17 * Math.min(1, scruff)));
    const hipShiftX = Math.sin(swingAngle) * (stretchPx * 0.55 + 9 * scruff);
    const slimX = 1 - Math.min(1, scruff) * 0.05;

    const upperEndSy = 372;
    const waistStartSy = 368;
    const waistEndSy = 412;
    const lowerStartSy = 408;
    const waistCropX = 226;
    const waistCropW = 142;
    const lowerCropX = 136;
    const lowerCropW = 332;

    const topOriginY = -dispH * 0.45;
    const baseWaistDispH = (waistEndSy - waistStartSy) * scale;
    const stretchedWaistH = baseWaistDispH + stretchPx;

    ctx.save();
    ctx.translate(g.charCenterX, g.pivotY - 58);
    ctx.rotate(this.bodyTilt * 0.7);

    const waistBottomY = topOriginY + waistStartSy * scale + stretchedWaistH;
    ctx.save();
    ctx.translate(hipShiftX, waistBottomY);
    ctx.rotate(swingAngle);
    ctx.scale(slimX, 1 + Math.min(1, scruff) * 0.035);
    ctx.drawImage(
      img,
      lowerCropX,
      lowerStartSy,
      lowerCropW,
      ih - lowerStartSy,
      -dispW * 0.5 + lowerCropX * scale,
      -3 * scale,
      lowerCropW * scale,
      (ih - lowerStartSy) * scale,
    );
    ctx.restore();

    const slices = 16;
    const srcSliceH = (waistEndSy - waistStartSy) / slices;
    const dstSliceH = stretchedWaistH / slices;
    const waistTopY = topOriginY + waistStartSy * scale;
    for (let i = 0; i < slices; i++) {
      const t0 = i / slices;
      const tMid = (i + 0.5) / slices;
      const curveX = hipShiftX * (tMid * tMid * 0.75 + tMid * 0.25);
      const sliceSlim = 1 - Math.sin(tMid * Math.PI) * Math.min(1, scruff) * 0.05;
      const dstX = (-dispW * 0.5 + waistCropX * scale) * sliceSlim + curveX;
      const dstW = waistCropW * scale * sliceSlim;
      ctx.drawImage(
        img,
        waistCropX,
        waistStartSy + t0 * (waistEndSy - waistStartSy),
        waistCropW,
        srcSliceH + 1.2,
        dstX,
        waistTopY + i * dstSliceH,
        dstW,
        dstSliceH + 1.1,
      );
    }

    for (const s of [
      { sx: 0, sw: 226 },
      { sx: 368, sw: iw - 368 },
    ]) {
      ctx.drawImage(
        img,
        s.sx,
        370,
        s.sw,
        84,
        -dispW * 0.5 + s.sx * scale,
        topOriginY + 370 * scale,
        s.sw * scale,
        84 * scale,
      );
    }

    ctx.drawImage(
      img,
      0,
      0,
      iw,
      upperEndSy,
      -dispW * 0.5,
      topOriginY,
      dispW,
      upperEndSy * scale,
    );

    this.drawHeadphoneMusicAura(
      ctx,
      { x: -dispW * 0.11, y: topOriginY + dispH * 0.16 },
      { x: dispW * 0.13, y: topOriginY + dispH * 0.18 },
      now,
    );

    if (extras.dizzyAmount > 0.15) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, extras.dizzyAmount);
      for (let i = 0; i < 4; i++) {
        const a = extras.dizzyPhase * 0.9 + (i * Math.PI) / 2;
        const sx = Math.cos(a) * (dispW * 0.22);
        const sy = topOriginY + 12 + Math.sin(a) * 9;
        ctx.font = '700 12px -apple-system, sans-serif';
        ctx.fillStyle = i % 2 === 0 ? '#5ef6ff' : '#ffe066';
        ctx.fillText('✦', sx - 5, sy);
      }
      ctx.restore();
    }

    ctx.restore();
  }

  /** Layer 1 (drawn BEFORE keyboard & mouse): ENE sleeveless desk upper body (or lifted full-body stretch). */
  public renderBody(
    ctx: CanvasRenderingContext2D,
    now: number,
    layout: DaFeiYuLayout,
    peekAmount: number,
    extras: EneStateExtras,
  ): void {
    const sprites = this.ensureSprites();
    const peekP = Math.max(0, Math.min(1, peekAmount));

    if (peekP > 0.45 && (extras.peekEdge === 'left' || extras.peekEdge === 'right')) {
      const peekImg = extras.peekEdge === 'left' ? sprites.peekLeft : sprites.peekRight;
      if (peekImg.complete && peekImg.naturalWidth > 0) {
        ctx.save();
        const bob = Math.sin(now * 0.003) * 2.5;
        const size = 236;
        const x = extras.peekEdge === 'left' ? -12 : layout.logicalW - size + 12;
        const y = layout.kbCenterY - 210 + bob;
        ctx.drawImage(peekImg, x, y, size, size);
        ctx.restore();
        return;
      }
    }

    const g = this.computeGeom(now, layout, extras);

    if (g.scruff > 0.08) {
      this.renderLiftedLongEne(ctx, g, extras, now);
      return;
    }

    if (this.restStage !== 'none') {
      return;
    }

    this.drawDesk(ctx, layout, now, false);
  }

  public deskFrame(layout: DaFeiYuLayout) {
    const size = Math.min(222, layout.kbWidth * 0.91);
    return {
      size,
      x: layout.kbCenterX - size / 2 + this.bodyShiftX * 0.14,
      y: layout.kbCenterY - layout.kbHeight * 0.30 - size + this.bodyBob * 1.2
        - this.musicGlow * Math.abs(Math.sin(this.musicPhase)) * 1.6,
    };
  }

  private drawDesk(ctx: CanvasRenderingContext2D, layout: DaFeiYuLayout, now: number, handsOnly: boolean) {
    const img = this.ensureSprites().deskIdle;
    if (!img.complete || !img.naturalWidth) return;
    const { size, x, y } = this.deskFrame(layout);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 1254, size / 1254);
    if (!handsOnly) {
      // Sleeves are drawn over the deck. Cut their matching rectangles out
      // here so raised wrists never reveal a second resting hand underneath.
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, 1254, 1254);
      ctx.rect(140, 1040, 435, 214);
      ctx.rect(646, 1040, 434, 214);
      ctx.clip('evenodd');
      ctx.drawImage(img, 0, 0, 1254, 1254);
      ctx.restore();
      this.drawDeskEyes(ctx, img, now < this.blinkUntil || layout.privacyMode);
      ctx.save();
      ctx.scale(1254 / size, 1254 / size);
      this.drawHeadphoneMusicAura(ctx, { x: size * .30, y: size * .34 },
        { x: size * .68, y: size * .32 }, now);
      ctx.restore();
    } else {
      // Composite only cuffs and fingers in front of the keycaps. Keep shoulders
      // attached and let each fingertip land independently below its rest line.
      const split = 1040;
      for (const [left, right, pressure] of [[140, 575, this.leftHand.squash],
                                             [646, 1080, this.rightHand.squash]]) {
        const scale = img.naturalWidth / 1254;
        const h = 1254 - split;
        ctx.drawImage(img, left * scale, split * scale, (right-left) * scale, h * scale,
          left, split, right-left, h + pressure * 20 - (now < this.waveUntil ? 15 * (1 + Math.sin(now * .012 + left)) : 0));
      }
    }
    ctx.restore();
  }

  private drawDeskEyes(ctx: CanvasRenderingContext2D, img: HTMLImageElement, closed: boolean) {
    if (!closed && Math.abs(this.gazeX) + Math.abs(this.gazeY) < .025) return;
    const sample = img.naturalWidth / 1254;
    for (const [lx, ly, rx, ry, ux, uy, bx, by, cx, cy] of [
      [504,438,587,453,548,393,538,504,558,447],
      [686,421,760,402,715,380,730,488,717,422],
    ]) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.quadraticCurveTo(ux, uy, rx, ry);
      ctx.quadraticCurveTo(bx, by, lx, ly);
      ctx.clip();
      ctx.fillStyle = closed ? '#ffdfcf' : '#fff8fa';
      ctx.fillRect(lx-2, 365, rx-lx+4, 145);
      if (closed) {
        ctx.strokeStyle = '#463444';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.quadraticCurveTo((lx+rx)/2, (ly+ry)/2 + 22, rx, ry);
        ctx.stroke();
      } else {
        const dx = this.gazeX * 18, dy = this.gazeY * 10;
        ctx.beginPath();
        ctx.ellipse(cx+dx, cy+dy, 28, 31, 0, 0, Math.PI*2);
        ctx.clip();
        ctx.drawImage(img, (cx-28)*sample,(cy-31)*sample,56*sample,62*sample,
          cx-28+dx,cy-31+dy,56,62);
      }
      ctx.restore();
    }
  }

  /**
   * Renders ENE's authentic `ENE-macOS` Keyboard Rest Modes (`sit`: `ene-seated.png` perched on keyboard top bezel;
   * `prone`: `ene-prone-closed-smile.png` / `ene-prone.png` lying across the keyboard).
   */
  private renderKeyboardRestPose(
    ctx: CanvasRenderingContext2D,
    now: number,
    layout: DaFeiYuLayout,
  ): void {
    const sprites = this.ensureSprites();
    const hopOffset =
      this.restTransitionT < 1 ? -Math.sin(this.restTransitionT * Math.PI) * 20 : 0;
    const hopScaleX = 1 + this.landingSquash * 0.06;
    const hopScaleY = 1 - this.landingSquash * 0.06;

    if (this.restStage === 'sit') {
      const isBlinking = now < this.blinkUntil || layout.petEnergy > 0.25;
      const sitImg = isBlinking ? sprites.restSitBlink : sprites.restSit;
      if (!sitImg.complete || sitImg.naturalWidth <= 0) return;

      const drawH = 250;
      const drawW = drawH * (sitImg.naturalWidth / sitImg.naturalHeight);
      const breathY = Math.sin(now * 0.0024) * 1.5;
      const swayRot =
        Math.sin(now * 0.0018) * 0.014 +
        (this.musicGlow > 0.05 ? Math.sin(this.musicPhase) * 0.028 * this.musicGlow : 0);

      const anchorX = layout.kbCenterX;
      const seatY = layout.kbCenterY - 26;

      ctx.save();
      const shGrad = ctx.createRadialGradient(anchorX, seatY + 6, 6, anchorX, seatY + 6, 56);
      shGrad.addColorStop(0, 'rgba(8, 14, 32, 0.44)');
      shGrad.addColorStop(0.65, 'rgba(8, 14, 32, 0.16)');
      shGrad.addColorStop(1, 'rgba(8, 14, 32, 0)');
      ctx.fillStyle = shGrad;
      ctx.beginPath();
      ctx.ellipse(anchorX, seatY + 6, 56, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(anchorX, seatY + breathY + hopOffset);
      ctx.rotate(swayRot);
      ctx.scale(hopScaleX, hopScaleY);
      const topY = -drawH * 0.535;
      ctx.drawImage(sitImg, -drawW * 0.5, topY, drawW, drawH);

      this.drawHeadphoneMusicAura(
        ctx,
        { x: -drawW * 0.12, y: topY + drawH * 0.17 },
        { x: drawW * 0.08, y: topY + drawH * 0.13 },
        now,
      );
      ctx.restore();
      return;
    }

    if (this.restStage === 'prone') {
      const eyesOpen = layout.petEnergy > 0.12 && now >= this.blinkUntil;
      const proneImg = eyesOpen ? sprites.restProne : sprites.restProneBlink;
      if (!proneImg.complete || proneImg.naturalWidth <= 0) return;

      const drawW = Math.min(292, layout.kbWidth * 1.08);
      const drawH = drawW * (proneImg.naturalHeight / proneImg.naturalWidth);
      const sleepBreath = Math.sin(now * 0.0019);
      const anchorX = layout.kbCenterX + 4;
      const anchorY = layout.kbCenterY + 8;

      ctx.save();
      const shGrad = ctx.createRadialGradient(anchorX - 6, anchorY + 6, 10, anchorX - 6, anchorY + 6, drawW * 0.44);
      shGrad.addColorStop(0, 'rgba(8, 14, 32, 0.46)');
      shGrad.addColorStop(0.7, 'rgba(8, 14, 32, 0.18)');
      shGrad.addColorStop(1, 'rgba(8, 14, 32, 0)');
      ctx.fillStyle = shGrad;
      ctx.beginPath();
      ctx.ellipse(anchorX - 6, anchorY + 6, drawW * 0.44, 19, layout.kbTiltRad, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(anchorX, anchorY + hopOffset);
      ctx.rotate(layout.kbTiltRad * 0.6);
      ctx.scale(
        hopScaleX * (1 - sleepBreath * 0.01),
        hopScaleY * (1 + sleepBreath * 0.015),
      );
      ctx.drawImage(proneImg, -drawW * 0.5, -drawH * 0.76, drawW, drawH);
      ctx.restore();
    }
  }

  /** Layer 3 (drawn AFTER keyboard & mouse): subtle ripples, rest poses, or her 2 curved billowy track-jacket moe-sleeves. */
  public renderForeground(
    ctx: CanvasRenderingContext2D,
    dt: number,
    now: number,
    layout: DaFeiYuLayout,
    extras: EneStateExtras,
  ): void {
    const g = this.computeGeom(now, layout, extras);

    // 1) Subtle Apple System Blue / Cyan keystroke glass pulse on pressed keys
    for (const rp of this.ripples) {
      ctx.save();
      ctx.globalAlpha = rp.life * 0.45;
      ctx.strokeStyle = '#38d6ff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r * 0.65, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2) Keyboard Rest Pose (`sit` or `prone`)
    if (g.scruff <= 0.08 && this.restStage !== 'none') {
      this.renderKeyboardRestPose(ctx, now, layout);
    } else if (g.scruff <= 0.08) {
      this.drawDesk(ctx, layout, now, true);
    }

    // 4) Canonical ENE Dialogue Toast or NowPlaying Track Pill above her head
    const showSpeech = now < this.speechUntil && this.speechText;
    const showTrack =
      !showSpeech &&
      now < this.trackBannerUntil &&
      this.trackBannerText &&
      this.musicGlow > 0.25 &&
      g.scruff < 0.1;

    if (showSpeech || showTrack) {
      const text = showSpeech ? this.speechText : this.trackBannerText;
      const rem = ((showSpeech ? this.speechUntil : this.trackBannerUntil) - now) / 1000;
      const alpha = Math.min(1, rem / 0.35);
      ctx.save();
      ctx.globalAlpha = alpha * 0.95;
      ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", sans-serif';
      const tw = ctx.measureText(text).width;
      const pw = Math.min(256, tw + 22);
      const anchorX =
        this.restStage === 'sit' || this.restStage === 'prone'
          ? layout.kbCenterX
          : g.charCenterX;
      const anchorTopY =
        this.restStage === 'sit'
          ? layout.kbCenterY - 178
          : this.restStage === 'prone'
            ? layout.kbCenterY - 132
            : Math.max(16, this.deskFrame(layout).y - 32);
      const px = Math.max(10, Math.min(layout.logicalW - pw - 10, anchorX - pw * 0.5));
      const py = Math.max(10, anchorTopY);

      ctx.fillStyle = 'rgba(24, 26, 34, 0.88)';
      ctx.strokeStyle = showSpeech ? 'rgba(56, 214, 255, 0.55)' : 'rgba(255, 255, 255, 0.20)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.roundRect(px, py, pw, 23, 11.5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#F5F5F7';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, px + pw * 0.5, py + 12);
      ctx.restore();
    }

    // 5) Floating musical notes ♪ ♫, cyber overdrive digits `0 1 ✦`, and sleepy `zZz`
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      if (p.kind === 'note') {
        ctx.font = '600 14px -apple-system, "SF Pro Display", sans-serif';
        ctx.strokeStyle = 'rgba(12, 22, 46, 0.78)';
        ctx.lineWidth = 2.6;
        ctx.strokeText(p.glyph, p.x, p.y);
        ctx.fillStyle = '#5cf6ff';
        ctx.fillText(p.glyph, p.x, p.y);
      } else if (p.kind === 'zzz') {
        ctx.font = '600 12.5px -apple-system, "SF Pro Rounded", sans-serif';
        ctx.strokeStyle = 'rgba(12, 22, 46, 0.75)';
        ctx.lineWidth = 2.5;
        ctx.strokeText(p.glyph, p.x, p.y);
        ctx.fillStyle = '#9ef6ff';
        ctx.fillText(p.glyph, p.x, p.y);
      } else if (p.kind === 'cyber') {
        ctx.font = '700 11.5px "SF Mono", Menlo, -apple-system, monospace';
        ctx.strokeStyle = 'rgba(10, 22, 48, 0.82)';
        ctx.lineWidth = 2.4;
        ctx.strokeText(p.glyph, p.x, p.y);
        ctx.fillStyle = '#38e8ff';
        ctx.fillText(p.glyph, p.x, p.y);
      } else {
        ctx.font = '600 11.5px -apple-system, sans-serif';
        ctx.fillStyle = '#5ef4ff';
        ctx.fillText(p.glyph, p.x, p.y);
      }
      ctx.restore();
    }
  }

  public renderEdgePeekHands(
    _ctx: CanvasRenderingContext2D,
    _edgeX: number,
    _midY: number,
    _isLeft: boolean,
    _peekP: number,
    _now: number,
  ): void {
    // Original `edge-peeks/ene-left.png` & `ene-right.png` already include ENE's hands gripping the screen edge!
  }

}
