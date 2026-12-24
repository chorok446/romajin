export async function waitForSpicetify(): Promise<void> {
  while (!(Spicetify?.Platform && Spicetify.Menu && Spicetify.ContextMenu && Spicetify.PopupModal && Spicetify.Player)) {
    await new Promise((r) => setTimeout(r, 100));
  }
}
