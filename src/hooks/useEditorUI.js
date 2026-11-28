import { useState } from "react";

// Which editor popups are open.
export function useEditorUI() {
    const [showShortcuts, setShowShortcuts] = useState(false);
    const [showWelcome, setShowWelcome] = useState(true);

    return {
        showShortcuts,
        setShowShortcuts,
        showWelcome,
        setShowWelcome,
    };
}
