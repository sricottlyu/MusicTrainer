import type { AudioContextLike } from './types';

export type GuitarToneMode = 'electric-clean' | 'electric-overdrive' | 'electric-distortion';

/**
 * 生成电子管风格非对称软过载 / 高增益失真传递函数曲线
 * @param drive 驱动增益倍数（过载约 3.5，高增益失真约 14）
 * @param asymmetry 非对称偶次谐波偏置（模拟电子管推挽偶次泛音温暖感）
 */
export function buildSaturationCurve(drive: number, asymmetry = 0.12, samples = 2048): Float32Array {
  const curve = new Float32Array(samples);
  const norm = Math.tanh(drive);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    const biased = x + asymmetry * x * x * (x >= 0 ? 1 : -0.5);
    curve[i] = Math.tanh(biased * drive) / norm;
  }
  return curve;
}

export interface GuitarAmpRig {
  /** 所有电吉他采样声部统一接入的汇流母线（保证和弦各音先叠加再共同进入非线性削波） */
  readonly inputSumBus: GainNode;
  dispose(): void;
}

/**
 * 构建电吉他清音 / 过载 / 失真物理效果链
 * - 清音：汇流 -> 温暖清音箱体高频柔化滤波 -> 响度配平输出
 * - 过载：汇流 -> 85Hz 前级低频收紧 -> 4x 过采样电子管软削波 -> 真实音箱 Cab IR 卷积 -> 响度配平
 * - 失真：汇流 -> 110Hz 紧致滤波 -> 4x 过采样高增益削波 -> 4x12 箱体 Cab IR 卷积 -> 高频毛刺柔化 -> 响度配平
 */
export function createGuitarAmpRig(
  ctx: AudioContextLike,
  mode: GuitarToneMode,
  cabIrBuffer: AudioBuffer | null
): GuitarAmpRig {
  const inputSumBus = ctx.createGain();
  const makeupGain = ctx.createGain();
  const nodesToDisconnect: Array<{ disconnect: () => void }> = [inputSumBus, makeupGain];

  if (mode === 'electric-clean') {
    inputSumBus.gain.value = 0.9;
    const warmLowpass = ctx.createBiquadFilter();
    warmLowpass.type = 'lowpass';
    warmLowpass.frequency.value = 6600;
    warmLowpass.Q.value = 0.7;

    makeupGain.gain.value = 0.92;

    inputSumBus.connect(warmLowpass);
    warmLowpass.connect(makeupGain);
    makeupGain.connect(ctx.destination as AudioNode);
    nodesToDisconnect.push(warmLowpass);
  } else if (mode === 'electric-overdrive') {
    inputSumBus.gain.value = 0.95;

    const preHp = ctx.createBiquadFilter();
    preHp.type = 'highpass';
    preHp.frequency.value = 85;

    const midPush = ctx.createBiquadFilter();
    midPush.type = 'peaking';
    midPush.frequency.value = 760;
    midPush.Q.value = 1.1;
    midPush.gain.value = 3.5;

    const shaper = ctx.createWaveShaper();
    shaper.curve = buildSaturationCurve(3.8, 0.15) as Float32Array<ArrayBuffer>;
    shaper.oversample = '4x';

    // 主观响度配平：抵消过载削波与箱体卷积带来的平均响度抬升，防止切音色炸耳机
    makeupGain.gain.value = 0.44;

    inputSumBus.connect(preHp);
    preHp.connect(midPush);
    midPush.connect(shaper);

    if (cabIrBuffer) {
      const convolver = ctx.createConvolver();
      convolver.normalize = true;
      convolver.buffer = cabIrBuffer;
      shaper.connect(convolver);
      convolver.connect(makeupGain);
      nodesToDisconnect.push(convolver);
    } else {
      shaper.connect(makeupGain);
    }

    makeupGain.connect(ctx.destination as AudioNode);
    nodesToDisconnect.push(preHp, midPush, shaper);
  } else {
    // electric-distortion
    inputSumBus.gain.value = 1.0;

    const preHp = ctx.createBiquadFilter();
    preHp.type = 'highpass';
    preHp.frequency.value = 115;

    const midFocus = ctx.createBiquadFilter();
    midFocus.type = 'peaking';
    midFocus.frequency.value = 1050;
    midFocus.Q.value = 1.25;
    midFocus.gain.value = 4.2;

    const shaper = ctx.createWaveShaper();
    shaper.curve = buildSaturationCurve(13.5, 0.08) as Float32Array<ArrayBuffer>;
    shaper.oversample = '4x';

    const postFizzTamer = ctx.createBiquadFilter();
    postFizzTamer.type = 'lowpass';
    postFizzTamer.frequency.value = 6200;
    postFizzTamer.Q.value = 0.75;

    makeupGain.gain.value = 0.34;

    inputSumBus.connect(preHp);
    preHp.connect(midFocus);
    midFocus.connect(shaper);

    if (cabIrBuffer) {
      const convolver = ctx.createConvolver();
      convolver.normalize = true;
      convolver.buffer = cabIrBuffer;
      shaper.connect(convolver);
      convolver.connect(postFizzTamer);
      nodesToDisconnect.push(convolver);
    } else {
      shaper.connect(postFizzTamer);
    }

    postFizzTamer.connect(makeupGain);
    makeupGain.connect(ctx.destination as AudioNode);
    nodesToDisconnect.push(preHp, midFocus, shaper, postFizzTamer);
  }

  return {
    inputSumBus,
    dispose() {
      for (const node of nodesToDisconnect) {
        try {
          node.disconnect();
        } catch {
          // 忽略已断开节点
        }
      }
    },
  };
}
