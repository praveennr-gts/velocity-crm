import {
	DefaultUser, Session
} from "next-auth";

import {
	JWT
} from "next-auth/jwt";

export interface IAuthUser extends DefaultUser, JWT, Session {
	// Add custom properties here
	FedAuth: string;
	velocityWebsite?: string;
}
