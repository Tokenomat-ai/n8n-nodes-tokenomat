import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
	Icon,
} from 'n8n-workflow';

export class TokenomatApi implements ICredentialType {
	name = 'tokenomatApi';

	displayName = 'Tokenomat API';

	icon: Icon = { light: 'file:../icons/tokenomat.svg', dark: 'file:../icons/tokenomat.dark.svg' };

	documentationUrl = 'https://tokenomat.ai/docs/n8n?utm_source=n8n&utm_medium=node';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			placeholder: 'e.g. tm_live_...',
			description:
				'Your Tokenomat API key. Create one at <a href="https://tokenomat.ai/profile/keys?utm_source=n8n&utm_medium=node" target="_blank">tokenomat.ai/profile/keys</a>.',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			required: true,
			default: 'https://api.tokenomat.ai/v1',
			description: 'Address of the Tokenomat gateway for text models. Keep the default value.',
		},
		{
			displayName: 'Media URL',
			name: 'mediaUrl',
			type: 'string',
			required: true,
			default: 'https://tokenomat.ai/api/media',
			description:
				'Address of the Tokenomat API for image and speech generation. Keep the default value.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl}}',
			url: '/models',
			method: 'GET',
		},
	};
}
