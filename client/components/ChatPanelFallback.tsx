import { Alert, AlertDescription, AlertTitle } from './ui/alert'
import { Button } from './ui/button'

export function ChatPanelFallback() {
	return (
		<div className="app-ui flex min-h-0 flex-col justify-center p-4"><Alert variant="destructive"><AlertTitle>Couldn’t load the conversation</AlertTitle><AlertDescription>Try reloading the page. Clearing local history will reset saved conversations.</AlertDescription></Alert>
			<Button variant="outline" className="mt-4"
				onClick={() => {
					localStorage.clear()
					window.location.reload()
				}}
			>
				Clear chat history
			</Button>
		</div>
	)
}
