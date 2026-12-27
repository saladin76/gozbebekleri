import { SITE_NAME, SITE_URL } from "@/lib/seo";
import { ORGANIZATION, organizationAddressLine, organizationContactLine } from "@/lib/organization";
export const SYSTEM_BRAND_NAME = SITE_NAME;
const configuredOrigin = process.env.APP_URL || process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXTAUTH_URL || SITE_URL;
export const SYSTEM_ORIGIN = new URL(configuredOrigin).origin;
export const SYSTEM_LOGO_PATH = process.env.NEXT_PUBLIC_SYSTEM_LOGO_PATH || "/logo.png";
export const SYSTEM_HOSTS = new Set([
  new URL(SYSTEM_ORIGIN).hostname,
  new URL(SYSTEM_ORIGIN).hostname.replace(/^www\./i, ""),
  "www." + new URL(SYSTEM_ORIGIN).hostname.replace(/^www\./i, ""),
]);
/**
 * Every field here defaulted to an empty string, so the receipt printed its
 * labels with nothing after them unless four environment variables were set on
 * the deployment — and none were. The association's own registration details
 * are the right default; the variables still override, for a staging site.
 */
export const SYSTEM_ORG = {
  orgLegalName: process.env.SYSTEM_ORG_LEGAL_NAME || ORGANIZATION.legalName,
  taxOffice: process.env.SYSTEM_ORG_TAX_OFFICE || ORGANIZATION.taxOffice,
  taxNo: process.env.SYSTEM_ORG_TAX_NUMBER || ORGANIZATION.taxNumber,
  orgAddress: process.env.SYSTEM_ORG_ADDRESS || organizationAddressLine(),
  orgContact: process.env.SYSTEM_ORG_CONTACT || organizationContactLine(),
};
