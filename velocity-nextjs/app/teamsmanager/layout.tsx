export default function Layout({ children }: { children: React.ReactNode }) {
	return (
		<div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "hidden" }}>
			{children}
		</div>
	);
}