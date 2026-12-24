import { Bell, Camera, Mic, MonitorUp, Network, type LucideIcon } from 'lucide-react';
import { openDevice } from '@/lib/device';
import { platform } from '@/lib/platform';
import type { MicrophoneSystemPermissionStatus, SystemPreferencePaneId } from '@shared/app_types';

export type GrantId = 'microphone' | 'camera' | 'screen' | 'notifications' | 'network';
export type GrantStatus = MicrophoneSystemPermissionStatus;

export interface SystemGrant {
	readonly id: GrantId;
	readonly icon: LucideIcon;
	readonly pane: SystemPreferencePaneId;
	readonly tellsRefusal: boolean;
	readonly read: () => Promise<GrantStatus>;
	readonly ask: () => Promise<GrantStatus>;
}

let notifications: GrantStatus = 'unknown';
let network: GrantStatus = 'unknown';

const DEVICES: readonly SystemGrant[] = [
	{
		id: 'microphone',
		icon: Mic,
		pane: 'Microphone',
		tellsRefusal: true,
		read: async () => (await window.app.getMicrophonePermission()).systemStatus,
		ask: async () => {
			if (platform === 'win') await openDevice({ audio: true });
			return (await window.app.requestMicrophonePermission()).systemStatus;
		},
	},
	{
		id: 'camera',
		icon: Camera,
		pane: 'Camera',
		tellsRefusal: true,
		read: async () => (await window.app.getCameraPermission()).systemStatus,
		ask: async () => {
			if (platform === 'win') await openDevice({ video: true });
			return (await window.app.requestCameraPermission()).systemStatus;
		},
	},
];

const MAC_ONLY: readonly SystemGrant[] = [
	{
		id: 'notifications',
		icon: Bell,
		pane: 'Notifications',
		tellsRefusal: false,
		read: () => Promise.resolve(notifications),
		ask: async () => (notifications = await window.app.requestNotificationPermission()),
	},
	{
		id: 'network',
		icon: Network,
		pane: 'LocalNetwork',
		tellsRefusal: false,
		read: () => Promise.resolve(network),
		ask: async () => (network = await window.app.requestLocalNetworkPermission()),
	},
	{
		id: 'screen',
		icon: MonitorUp,
		pane: 'ScreenCapture',
		tellsRefusal: false,
		read: async () => (await window.app.getScreenCapturePermission()).systemStatus,
		ask: async () => (await window.app.requestScreenCapturePermission()).systemStatus,
	},
];

export const SYSTEM_GRANTS: readonly SystemGrant[] =
	platform === 'mac'
		? [...DEVICES, ...MAC_ONLY].filter(({ id }) => id !== 'network' || window.app.asksForLocalNetwork)
		: platform === 'win'
			? DEVICES
			: [];
