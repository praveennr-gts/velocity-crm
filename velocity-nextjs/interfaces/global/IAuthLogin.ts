export interface IAuthLogin {
	Status: boolean,
	Message: string,
	Data: {
		token: string,
		velocityWebsiteUrl: string
	},
	SerializedProperties: null
}
