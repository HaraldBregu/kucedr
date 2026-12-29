import { Image, Music2, Video, Volume2 } from '@kucedr/icons';
import { toolModelApi } from './toolmodel';

const music = toolModelApi('audio');
const image = toolModelApi('image');
const video = toolModelApi('video');

export const CHAT_MEDIA_MODELS = {
	voice: {
		api: () => window.models.voice,
		capability: 'text-to-speech',
		titleKey: 'settings.modelServices.voiceName',
		descriptionKey: 'settings.modelServices.textToSpeechModelDescription',
		icon: Volume2,
	},
	music: {
		api: () => music,
		capability: 'text-to-audio',
		titleKey: 'settings.tabs.music',
		descriptionKey: 'settings.modelServices.musicModelDescription',
		icon: Music2,
	},
	image: {
		api: () => image,
		capability: 'text-to-image',
		titleKey: 'settings.tabs.image',
		descriptionKey: 'settings.modelServices.imageModelDescription',
		icon: Image,
	},
	video: {
		api: () => video,
		capability: 'text-to-video',
		titleKey: 'settings.tabs.video',
		descriptionKey: 'settings.modelServices.videoModelDescription',
		icon: Video,
	},
} as const;

export type ChatMediaModel = keyof typeof CHAT_MEDIA_MODELS;
