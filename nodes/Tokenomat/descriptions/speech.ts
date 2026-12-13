import type { INodeProperties } from 'n8n-workflow';

const showForGenerate = { resource: ['speech'], operation: ['generate'] };

/** Speech models of the media API. The first one is the default. */
export const GEMINI_SPEECH_MODEL = 'gemini-3.8-flash-tts';
export const ELEVEN_SPEECH_MODEL = 'eleven_v4_turbo';

/** Value of the Eleven voice list that shows the field for a voice ID of one's own. */
export const CUSTOM_VOICE = '__custom';

/**
 * Eleven v4 Turbo voices from the Tokenomat catalog (`list_models`), the same IDs. Any other ElevenLabs voice ID of
 * 20 letters and digits works through Custom Voice ID. Sarah is one of the ElevenLabs default voices, which
 * ElevenLabs retires after 2026-12-31; the others do not expire.
 */
const ELEVEN_MORE_VOICES: Array<{ name: string; value: string; description: string }> = [
	{ name: 'Sarah', value: 'EXAVITQu4vr4xnSDxMaL', description: 'Mature, reassuring (female), available until 2026-12-31' },
	{ name: 'Charlotte', value: 'XB0fDUnXU5powFXDhCwa', description: 'Calm narration (female)' },
	{ name: 'Elara', value: 'WQP7cQUF5aAS6Axh5yaa', description: 'Crisp professional narrator (female)' },
	{ name: 'Alicia', value: 'BFd5oBc2DDna33pSi4Gf', description: 'Polished global anchor (female)' },
	{ name: 'Jade', value: 'g7LVvkPWALzPxOQbF6OE', description: 'Upbeat and natural (female)' },
	{ name: 'Maisie', value: 'QtY3JBOUKEB5xzrRfOKc', description: 'Friendly casual (female)' },
	{ name: 'Florence', value: '22N9cF8z0o7y23njdyaY', description: 'Atmospheric storyteller (female)' },
	{ name: 'Eldrin', value: '6WwXjDDEMyNmFG95zycZ', description: 'Crisp British baritone (male)' },
	{ name: 'Finley', value: 'fnYMz3F5gMEDGMWcH1ex', description: 'Articulate anchor (male)' },
	{ name: 'Darian', value: 'gOupLcAkjEnguROwi4oS', description: 'Warm grounded storyteller (male)' },
	{ name: 'Lawrence', value: 'ktkP7Nsj67dw2zcplQYt', description: 'Bright and informative (male)' },
	{ name: 'Caleb', value: 'AaOhDHYJ1XLZk74lXhdE', description: 'Trusted guide (male)' },
	{ name: 'Sawyer', value: '8dEUmyPMdDdK91vboYih', description: 'Midnight storyteller (male)' },
	{ name: 'Wyatt', value: 'FrS6cKLB1wg4WYgPa9GW', description: 'Seasoned mentor (male)' },
];

const VOICES = [
	'Achernar',
	'Achird',
	'Algenib',
	'Algieba',
	'Alnilam',
	'Aoede',
	'Autonoe',
	'Callirrhoe',
	'Charon',
	'Despina',
	'Enceladus',
	'Erinome',
	'Fenrir',
	'Gacrux',
	'Iapetus',
	'Kore',
	'Laomedeia',
	'Leda',
	'Orus',
	'Puck',
	'Pulcherrima',
	'Rasalgethi',
	'Sadachbia',
	'Sadaltager',
	'Schedar',
	'Sulafat',
	'Umbriel',
	'Vindemiatrix',
	'Zephyr',
	'Zubenelgenubi',
];

export const speechFields: INodeProperties[] = [
	{
		displayName: 'Model',
		name: 'speechModel',
		type: 'options',
		default: GEMINI_SPEECH_MODEL,
		description: 'The speech model. Prices per started block of characters are in the Tokenomat media catalog.',
		displayOptions: { show: showForGenerate },
		options: [
			{
				name: 'Gemini 3.8 Flash TTS',
				value: GEMINI_SPEECH_MODEL,
				description: 'WAV. 30 voices, 130+ languages, style direction and inline tags.',
			},
			{
				name: 'Eleven V4 Turbo',
				value: ELEVEN_SPEECH_MODEL,
				description: 'MP3. ElevenLabs voices, including a voice ID of your own.',
			},
		],
	},
	{
		displayName: 'Text',
		name: 'text',
		type: 'string',
		typeOptions: { rows: 3 },
		required: true,
		default: '',
		placeholder: 'e.g. Welcome to our weekly product update',
		description:
			'The exact text to speak. Gemini 3.8 Flash TTS: together with the style up to 8,000 bytes in UTF-8 (about 8,000 Latin or 4,000 Cyrillic characters), inline tags such as [whispers] or [laughs] are supported. Eleven v4 Turbo: up to 5,000 characters.',
		displayOptions: { show: showForGenerate },
	},
	{
		displayName: 'Voice',
		name: 'voice',
		type: 'options',
		default: 'Kore',
		description: 'The voice that reads the text',
		displayOptions: { show: { ...showForGenerate, speechModel: [GEMINI_SPEECH_MODEL] } },
		options: VOICES.map((voice) => ({ name: voice, value: voice })),
	},
	{
		displayName: 'Voice',
		name: 'elevenVoice',
		type: 'options',
		default: 'OZ0L6eISlOejga3XjDFt',
		description: 'The ElevenLabs voice that reads the text',
		displayOptions: { show: { ...showForGenerate, speechModel: [ELEVEN_SPEECH_MODEL] } },
		options: [
			{ name: 'Talia', value: 'OZ0L6eISlOejga3XjDFt', description: 'Warm, soft guide (female)' },
			...ELEVEN_MORE_VOICES,
			{ name: 'Custom Voice ID', value: CUSTOM_VOICE, description: 'Any other ElevenLabs voice ID' },
		],
	},
	{
		displayName: 'Custom Voice ID',
		name: 'elevenVoiceId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. XB0fDUnXU5powFXDhCwa',
		description: 'An ElevenLabs voice ID: 20 letters and digits',
		displayOptions: {
			show: { ...showForGenerate, speechModel: [ELEVEN_SPEECH_MODEL], elevenVoice: [CUSTOM_VOICE] },
		},
	},
	{
		displayName: 'Download Audio',
		name: 'download',
		type: 'boolean',
		default: true,
		description:
			'Whether to download the audio file (WAV or MP3, by model) into a binary field. When turned off, the output contains only a link, which is valid for 24 hours.',
		displayOptions: { show: showForGenerate },
	},
	{
		displayName: 'Put Output in Field',
		name: 'binaryPropertyName',
		type: 'string',
		default: 'data',
		placeholder: 'e.g. data',
		hint: 'The name of the output binary field to put the audio in',
		displayOptions: { show: { ...showForGenerate, download: [true] } },
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: showForGenerate },
		options: [
			{
				displayName: 'Idempotency Key',
				name: 'idempotencyKey',
				type: 'string',
				default: '',
				placeholder: 'e.g. episode-12-intro',
				description:
					'A unique string of up to 64 characters. A retry with the same key never charges twice and returns the original audio. Leave empty to let the node use a key of its own for this execution and item, so Retry On Fail never charges twice.',
			},
			{
				displayName: 'Language',
				name: 'languageCode',
				type: 'string',
				default: '',
				placeholder: 'e.g. en-US',
				description:
					'Gemini 3.8 Flash TTS only. The locale of the text as a BCP-47 code. Leave empty to detect it automatically.',
			},
			{
				displayName: 'Style',
				name: 'style',
				type: 'string',
				typeOptions: { rows: 2 },
				default: '',
				placeholder: 'e.g. Calm narrator, slow pace',
				description:
					'Gemini 3.8 Flash TTS only. Direction for the voice: persona, scene, emotion, accent or pace, up to 1500 characters.',
			},
		],
	},
];
