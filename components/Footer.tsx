"use client";
import React, { useEffect, useState } from "react";
import Image from "next/image";
import {
  Mail,
  Phone,
  MapPin,
  Facebook,
  Instagram,
  Youtube,
  Twitter,
  Send,
  Heart,
  ChevronRight,
} from "lucide-react";
import { useTranslations, useLocale } from "next-intl";
import { useSession } from "next-auth/react";
import { usePathname, useRouter } from "@/i18n/routing";
import { Link } from "@/i18n/routing";
import { useSearchParams } from "next/navigation";
import SignInDialog from "@/components/SignInDialog";
import {
  appendCurrencyQuery,
  getCurrencyCodeForLinks,
} from "@/lib/currency-link";
import { getSocialLinks } from "@/lib/social-links";
import { track } from "@vercel/analytics";

const LOGO_URL = "/logo-white.png";

const Footer = () => {
  const t = useTranslations("Footer");
  const locale = useLocale();
  const nav = useTranslations("Navbar");
  const { data: session } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [body, setBody] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState("");
  const [isSignInOpen, setIsSignInOpen] = useState(false);
  const [categories, setCategories] = useState<
    { id: string; slug?: string | null; name: string }[]
  >([]);
  const pendingMessageKey = "footer_pending_contact_message";
  const signInCallbackUrl =
    typeof window !== "undefined"
      ? `${window.location.pathname}?footerMessageSent=1`
      : undefined;

  useEffect(() => {
    const shouldSend = searchParams.get("footerMessageSent") === "1";
    if (!shouldSend || !session?.user?.id) return;
    const run = async () => {
      try {
        const raw = window.sessionStorage.getItem(pendingMessageKey);
        if (!raw) {
          router.replace(
            appendCurrencyQuery(pathname, getCurrencyCodeForLinks()),
          );
          return;
        }
        const parsed = JSON.parse(raw) as { body?: string; locale?: string };
        const trimmed = (parsed.body || "").trim();
        if (!trimmed) {
          window.sessionStorage.removeItem(pendingMessageKey);
          router.replace(
            appendCurrencyQuery(pathname, getCurrencyCodeForLinks()),
          );
          return;
        }
        const res = await fetch("/api/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            body: trimmed,
            locale: parsed.locale || locale,
            subject: "COMPLAINT",
          }),
        });
        if (!res.ok) throw new Error("Failed");
        window.sessionStorage.removeItem(pendingMessageKey);
        setBody("");
        setSubmitMessage(t("sendSuccess"));
        try {
          track("contact_message_sent", {
            source: "footer_after_signin",
            subject: "COMPLAINT",
            locale,
          });
        } catch {}
        setTimeout(() => setSubmitMessage(""), 4000);
      } catch {
        try {
          track("contact_message_failed", {
            source: "footer_after_signin",
            subject: "COMPLAINT",
            locale,
          });
        } catch {}
        setSubmitMessage(t("sendError"));
        setTimeout(() => setSubmitMessage(""), 3000);
      } finally {
        router.replace(
          appendCurrencyQuery(pathname, getCurrencyCodeForLinks()),
        );
      }
    };
    run();
  }, [searchParams, session?.user?.id, pathname, router, t, locale]);

  useEffect(() => {
    fetch(`/api/categories?locale=${locale}&limit=20&navigation=true`)
      .then((r) => r.json())
      .then((data) => {
        const items = data?.items ?? data ?? [];
        if (Array.isArray(items)) {
          setCategories(
            items.map(
              (c: { id: string; name: string; slug?: string | null }) => ({
                id: c.id,
                slug: c.slug ?? null,
                name: c.name,
              }),
            ),
          );
        }
      })
      .catch(() => {});
  }, [locale]);

  const handleMessageSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = body.trim();
    if (!trimmed || trimmed.length < 3) {
      setSubmitMessage(t("sendError"));
      setTimeout(() => setSubmitMessage(""), 3000);
      return;
    }
    if (!session?.user?.id) {
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem(
          pendingMessageKey,
          JSON.stringify({ body: trimmed, locale }),
        );
      }
      setIsSignInOpen(true);
      return;
    }
    setIsSubmitting(true);
    setSubmitMessage("");
    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: trimmed, locale, subject: "COMPLAINT" }),
      });
      if (!res.ok) throw new Error("Failed");
      setSubmitMessage(t("sendSuccess"));
      setBody("");
      try {
        track("contact_message_sent", {
          source: "footer",
          subject: "COMPLAINT",
          locale,
        });
      } catch {}
      setTimeout(() => setSubmitMessage(""), 4000);
    } catch {
      try {
        track("contact_message_failed", {
          source: "footer",
          subject: "COMPLAINT",
          locale,
        });
      } catch {}
      setSubmitMessage(t("sendError"));
      setTimeout(() => setSubmitMessage(""), 3000);
    } finally {
      setIsSubmitting(false);
    }
  };

  const quickLinks = [
    { label: nav("about"), href: "/about-us" },
    { label: nav("projects"), href: "/campaigns" },
    { label: nav("news"), href: "/blog" },
    { label: nav("activities"), href: "/campaigns" },
    { label: nav("contact"), href: "/contact-us" },
    { label: t("privacyPolicy"), href: "/privacy" },
    { label: t("termsOfUse"), href: "/terms" },
  ];

  const social = getSocialLinks(locale);
  const socialLinks = [
    { Icon: Facebook, href: social.facebook, label: "Facebook" },
    { Icon: Twitter, href: social.twitter, label: "Twitter" },
    { Icon: Instagram, href: social.instagram, label: "Instagram" },
    { Icon: Youtube, href: social.youtube, label: "Youtube" },
  ] as const;

  return (
    <footer className="bg-site-footer text-white">
      {/* ── Main content ── */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-10 gap-2">
          {/* ── Brand ── */}
          <div className="sm:col-span-2 lg:col-span-1 flex flex-col">
            <Link href="/" className="inline-block mb-5">
              <Image
                src={LOGO_URL}
                alt="Logo"
                width={112}
                height={56}
                className="h-14 w-auto object-contain brightness-0 invert"
              />
            </Link>
            <p className="text-sm text-white/70 leading-relaxed mb-6 max-w-xs">
              {t("aboutUsDesc1")}
            </p>
            {/* Social icons */}
            <div className="flex items-center gap-2 mt-auto">
              {socialLinks.map(({ Icon, href, label }) => (
                <a
                  key={label}
                  href={href}
                  aria-label={label}
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-site-action flex items-center justify-center transition-colors"
                >
                  <Icon className="w-4 h-4" />
                </a>
              ))}
            </div>
          </div>

          {/* ── Online Donate ── */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-widest mb-5 text-white/50 border-b border-white/10 pb-3">
              {t("onlineDonate")}
            </h4>
            <ul className="space-y-2.5">
              {categories.map((cat) => (
                <li key={cat.id}>
                  <Link
                    href={`/category/${cat.slug || cat.id}`}
                    className="group flex items-center gap-1.5 text-sm text-white/65 hover:text-white transition-colors"
                  >
                    <ChevronRight className="w-3.5 h-3.5 text-site-orange-bright flex-shrink-0 ltr:group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5 transition-transform" />
                    {cat.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* ── Quick Links ── */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-widest mb-5 text-white/50 border-b border-white/10 pb-3">
              {t("quickLinks")}
            </h4>
            <ul className="space-y-2.5">
              {quickLinks.map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    className="group flex items-center gap-1.5 text-sm text-white/65 hover:text-white transition-colors"
                  >
                    <ChevronRight className="w-3.5 h-3.5 text-site-orange-bright flex-shrink-0 ltr:group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5 transition-transform" />
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* ── Contact + Message ── */}
          <div className="sm:col-span-2 lg:col-span-1">
            <h4 className="text-xs font-bold uppercase tracking-widest mb-5 text-white/50 border-b border-white/10 pb-3">
              {t("contactUs")}
            </h4>

            {/* Contact info */}
            <ul className="space-y-3 mb-6">
              <li className="flex items-start gap-3 text-sm text-white/70">
                <MapPin className="w-4 h-4 mt-0.5 flex-shrink-0 text-site-orange-bright" />
                {t("location")}
              </li>
              <li>
                <a
                  href="tel:+902122885930"
                  className="flex items-center gap-3 text-sm text-white/70 hover:text-white transition-colors"
                >
                  <Phone className="w-4 h-4 flex-shrink-0 text-site-orange-bright" />
                  <span dir="ltr">+90 212 288 59 30</span>
                </a>
              </li>
              <li>
                <a
                  href="mailto:info@gozbebekleri.org.tr"
                  className="flex items-center gap-3 text-sm text-white/70 hover:text-white transition-colors"
                >
                  <Mail className="w-4 h-4 flex-shrink-0 text-site-orange-bright" />
                  info@gozbebekleri.org.tr
                </a>
              </li>
            </ul>

            {/* Message form */}
            <form
              onSubmit={handleMessageSubmit}
              className="flex flex-col gap-2"
            >
              <textarea
                aria-label={t("messageLabel")}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={t("messagePlaceholder")}
                disabled={isSubmitting}
                rows={3}
                className="w-full px-4 py-3 text-sm rounded-xl bg-white/10 border border-white/20 text-white placeholder:text-white/40 focus:outline-none focus:border-site-action/60 focus:bg-white/15 resize-none disabled:opacity-50 transition-colors"
              />
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex items-center justify-center gap-2 w-full py-2.5 bg-site-action hover:bg-site-action-hover text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                {isSubmitting ? t("sending") : t("send")}
              </button>
            </form>
            {submitMessage && (
              <p
                className={`mt-2 text-xs ${/success|نجاح|başar/i.test(submitMessage) ? "text-green-300" : "text-red-300"}`}
              >
                {submitMessage}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* ── Bottom bar ── */}
      <div className="border-t border-white/10 bg-site-footer-deep">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-white/50">
          <p className="flex items-center gap-1.5">
            <Heart className="w-3 h-3 text-site-orange-bright" />
            {t("copyright", { year: new Date().getFullYear() })}
          </p>
          <a
            href="https://www.jubyte.net"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-white transition-colors"
          >
            {t("developedBy")}
          </a>
        </div>
      </div>

      <SignInDialog
        isOpen={isSignInOpen}
        onClose={() => setIsSignInOpen(false)}
        callbackUrl={signInCallbackUrl}
      />
    </footer>
  );
};

export default Footer;
