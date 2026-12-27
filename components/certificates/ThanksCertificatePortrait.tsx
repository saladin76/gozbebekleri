import ThanksCertificate, { type ThanksCertificateProps } from "./ThanksCertificate";

/**
 * The thank-you certificate, portrait.
 *
 * The landscape sheet is the one issued to donors and e-mailed; this one is
 * offered inside the dashboard for an admin who wants a tall frame.
 *
 * It used to be a second copy of the whole sheet — its own frame, its own type
 * scale, its own footer — and the two had already drifted: the landscape sheet
 * was rebuilt and this one still carried the old plaque. One design in one
 * file, two proportions, so they cannot diverge again.
 */
export default function ThanksCertificatePortrait(props: Omit<ThanksCertificateProps, "aspect">) {
  return <ThanksCertificate {...props} aspect="portrait" />;
}
