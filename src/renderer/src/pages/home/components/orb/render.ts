import { CircleGeometry, Color, Mesh, OrthographicCamera, RepeatWrapping, ShaderMaterial, TextureLoader, WebGLRenderer } from 'three';
import type { RefObject } from 'react';
import type { OrbState } from './Orb';
import fragmentShader from './fragment.glsl?raw';
import noise from './noise.png';

export function render(canvas: HTMLCanvasElement, state: RefObject<OrbState>): (() => void) | undefined {
	const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
	if (!context) return;
	const renderer = new WebGLRenderer({ canvas, context });
	const size = canvas.clientWidth * Math.min(devicePixelRatio, 2);
	renderer.setSize(size, size, false);
	const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 2);
	camera.position.z = 1;
	const geometry = new CircleGeometry(1, 96);
	let stopped = false;
	let frame = 0;
	let timer = 0;
	let last = 0;
	let speed = 0.1;
	let bins = new Uint8Array(0);
	const reduced = matchMedia('(prefers-reduced-motion: reduce)');
	const texture = new TextureLoader().load(noise, () => {
		if (!stopped) frame = requestAnimationFrame(draw);
	});
	texture.wrapS = texture.wrapT = RepeatWrapping;
	const uniforms = {
		uColor1: { value: new Color('#CADCFC') },
		uColor2: { value: new Color('#A0B9D1') },
		uOffsets: { value: Float32Array.from({ length: 7 }, () => Math.random() * Math.PI * 2) },
		uPerlinTexture: { value: texture },
		uTime: { value: 0 },
		uAnimation: { value: 0.1 },
		uInverted: { value: 0 },
		uInputVolume: { value: 0 },
		uOutputVolume: { value: 0 },
		uOpacity: { value: 1 },
	};
	const material = new ShaderMaterial({
		uniforms,
		fragmentShader,
		vertexShader: `
			varying vec2 vUv;
			void main() {
				vUv = uv;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
			}
		`,
	});
	const orb = new Mesh(geometry, material);
	const draw = (time: number): void => {
		const delta = Math.min((time - last) / 1000, 0.05);
		last = time;
		const { analyser, status, muted } = state.current;
		const speaking = status === 'speaking';
		const listening = status === 'listening' && !muted;
		let volume = 0;
		if (analyser && (speaking || listening)) {
			if (bins.length !== analyser.frequencyBinCount) bins = new Uint8Array(analyser.frequencyBinCount);
			analyser.getByteFrequencyData(bins);
			for (let i = 2; i < bins.length * 0.3; i++) volume = Math.max(volume, bins[i] / 255);
		}
		const input = listening ? volume : 0;
		const output = speaking ? volume : status === 'thinking' ? 0.48 : 0.15;
		uniforms.uInputVolume.value += (input - uniforms.uInputVolume.value) * 0.2;
		uniforms.uOutputVolume.value += (output - uniforms.uOutputVolume.value) * 0.2;
		speed += (1 - 0.9 * (uniforms.uOutputVolume.value - 1) ** 2 - speed) * 0.12;
		uniforms.uAnimation.value += delta * speed;
		uniforms.uTime.value += delta * 0.5;
		uniforms.uInverted.value = Number(document.documentElement.classList.contains('dark'));
		renderer.render(orb, camera);
		// About 35 pictures a second in a call, two once it has failed.
		if (!reduced.matches) timer = window.setTimeout(() => (frame = requestAnimationFrame(draw)), status === 'error' ? 500 : 25);
	};
	return () => {
		stopped = true;
		cancelAnimationFrame(frame);
		clearTimeout(timer);
		texture.dispose();
		material.dispose();
		geometry.dispose();
		renderer.dispose();
	};
}
