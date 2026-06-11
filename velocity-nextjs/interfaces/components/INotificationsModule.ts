export interface INotificationsNodule {
	id?: string;
	type?: "success" | "warning" | "danger" | "info" | undefined;
	message?: string;
	title?: string;
}
