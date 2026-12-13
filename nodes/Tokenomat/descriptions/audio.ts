import type { INodeProperties } from 'n8n-workflow';

const showForTranscribe = { resource: ['audio'], operation: ['transcribe'] };

/**
 * The default speech recognition model of Audio → Transcribe. One place: when the model of the gateway changes,
 * change it here.
 */
export const DEFAULT_TRANSCRIPTION_MODEL = 'scribe_v3';

export const audioFields: INodeProperties[] = [
	{
		displayName: 'Input Binary Field',
		name: 'binaryPropertyName',
		type: 'string',
		required: true,
		default: 'data',
		placeholder: 'e.g. data',
		hint: 'The name of the input binary field that holds the audio or video file',
		displayOptions: { show: showForTranscribe },
	},
	{
		displayName: 'Model',
		name: 'transcriptionModel',
		type: 'string',
		required: true,
		default: DEFAULT_TRANSCRIPTION_MODEL,
		description: 'The speech recognition model. Keep the default value unless Tokenomat names another one.',
		displayOptions: { show: showForTranscribe },
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: showForTranscribe },
		options: [
			{
				displayName: 'Language',
				name: 'language',
				type: 'string',
				default: '',
				placeholder: 'e.g. en',
				description:
					'The language of the audio as an ISO-639-1 code such as en or ru. Leave empty to detect it automatically.',
			},
			{
				displayName: 'Response Format',
				name: 'responseFormat',
				type: 'options',
				default: 'json',
				description: 'The shape of the transcript',
				options: [
					{ name: 'JSON', value: 'json', description: 'An object with the text' },
					{ name: 'SRT', value: 'srt', description: 'Subtitles in the SRT format' },
					{ name: 'Text', value: 'text', description: 'Plain text' },
					{
						name: 'Verbose JSON',
						value: 'verbose_json',
						description: 'The text with the language, the duration and timed segments',
					},
					{ name: 'VTT', value: 'vtt', description: 'Subtitles in the WebVTT format' },
				],
			},
		],
	},
];
