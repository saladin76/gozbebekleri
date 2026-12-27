/**
 * Why a waqf certificate can be refused.
 *
 * The association runs no endowment (waqf) project, so nothing on the site can
 * produce one of these; the only way to issue one is this manual panel. But the
 * sheet's substance is `waqfLegalText`, a religious and legal declaration that
 * the donor's money has been endowed — and the text that shipped with the
 * ported templates was an e-mail footer tagline, which would have gone out over
 * the association's name as a shar'i undertaking.
 *
 * The text is now empty rather than wrong, and a certificate whose declaration
 * is empty is refused. Nobody has to remember to switch anything off, and the
 * day the association does start an endowment and writes its own declaration in
 * the dashboard, issuing works again with no code change.
 */
export class WaqfDeclarationMissingError extends Error {
  readonly code = "WAQF_DECLARATION_MISSING";
  constructor() {
    super("The waqf certificate's legal declaration is empty");
    this.name = "WaqfDeclarationMissingError";
  }
}

export function waqfDeclarationMissing(copy: { legalText: string }): boolean {
  return !copy.legalText.trim();
}
