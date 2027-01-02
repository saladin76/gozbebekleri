import type { Config } from "tailwindcss";
import { siteColors, siteRadii, siteShadows, siteType, siteSpacing } from "./lib/design/site-tokens";
import { cssEase, siteDuration } from "./lib/design/motion-tokens";

export default {
    darkMode: ["class"],
    content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
  	extend: {
  		fontFamily: {
  			// Both stacks list the OTHER script's face as a fallback, so a page in one
  			// direction still renders stray words of the other correctly instead of
  			// dropping to a system face mid-sentence (Arabic names on an EN page,
  			// Latin brand names in Arabic copy).
  			//
  			// `sans` overrides Tailwind's default so Latin locales get Poppins. Before
  			// this, `--font-poppins` was loaded in app/layout.tsx but referenced by
  			// nothing, and every Latin locale (en/tr/fr/de/es/pt/id) rendered in
  			// Noto Kufi Arabic — a display Kufi face drawing Latin glyphs.
  			sans: ["var(--font-poppins)", "var(--font-arabic)", "system-ui", "Segoe UI", "Arial", "sans-serif"],
  			arabic: ["var(--font-arabic)", "var(--font-poppins)", "system-ui", "Segoe UI", "Arial", "sans-serif"],
  			poppins: ["var(--font-poppins)", "system-ui", "sans-serif"],
  			// The public site's face: Tajawal for Arabic, Plus Jakarta Sans for
  			// Latin — the pair the association already designs with. The order is
  			// the mechanism, not a preference: a browser picks a font per
  			// character, and Tajawal here carries no Latin letters and no digits,
  			// so every Latin word and every price falls through to Jakarta by
  			// itself. The `-ext` face catches Turkish ğ ş İ ı, which the Latin
  			// subset leaves out. Every public page goes through this one token,
  			// so the faces change here and nowhere else. The dashboard sits
  			// outside it and keeps Noto Kufi and Poppins.
  			brand: ["var(--font-tajawal)", "var(--font-jakarta)", "var(--font-jakarta-ext)", "system-ui", "Segoe UI", "Arial", "sans-serif"],
  			verse: ["var(--font-verse)", "serif"],
  		},
  		// `site-*` tokens: see lib/design/site-tokens.ts.
  		fontSize: { ...siteType },
  		boxShadow: {
  			'site-card': siteShadows.card,
  			'site-float': siteShadows.float,
  			'site-float-dark': siteShadows.floatDark,
  		},
  		maxWidth: {
  			'site': siteSpacing.container,
  		},
  		spacing: {
  			'site-section': siteSpacing.section,
  			'site-section-sm': siteSpacing.sectionMobile,
  		},
  		colors: {
  			site: {
  				ink: siteColors.ink,
  				muted: siteColors.muted,
  				body: siteColors.body,
  				blue: siteColors.blue,
  				'blue-dark': siteColors.blueDark,
  				tint: siteColors.tint,
  				panel: siteColors.panel,
  				ground: siteColors.ground,
  				line: siteColors.line,
  				'line-strong': siteColors.lineStrong,
  				action: siteColors.action,
  				'action-hover': siteColors.actionHover,
  				'orange-bright': siteColors.orangeBright,
  				progress: siteColors.progress,
  				footer: siteColors.footer,
  				'footer-deep': siteColors.footerDeep,
  				overlay: siteColors.overlay,
  			},
  			// Brand palette. Previously the brand blue was pasted as a raw `#025EB8` literal
  			// in ~750 places across ~170 dashboard files, so a palette change meant editing
  			// every one of them. `brand-600` IS `#025EB8`; `brand-700` is `#024A92` and
  			// `brand.dark` is `#014FA0`, both of which already appeared as hover-state
  			// literals in the existing code, so the scale is a superset of what was in use.
  			brand: {
  				DEFAULT: '#025EB8',
  				dark: '#014FA0',
  				50:  '#EFF6FF',
  				100: '#DBEBFE',
  				200: '#BEDBFD',
  				300: '#8FC4FB',
  				400: '#3E9BF4',
  				500: '#0E76D9',
  				600: '#025EB8',
  				700: '#024A92',
  				800: '#053C74',
  				900: '#0A3260',
  				950: '#07203F',
  			},
  			// Deliberately NOT named `accent` — that key is already the shadcn neutral-gray
  			// token used by every `hover:bg-accent` ghost button. Overloading it would
  			// turn every ghost hover orange.
  			'brand-orange': {
  				DEFAULT: '#FA5D17',
  				50:  '#FFF4ED',
  				100: '#FFE6D5',
  				200: '#FEC8AA',
  				300: '#FDA274',
  				400: '#FC7A3C',
  				500: '#FA5D17',
  				600: '#EB420D',
  				700: '#C32F0D',
  				800: '#9B2813',
  				900: '#7D2413',
  			},
  			background: 'hsl(var(--background))',
  			foreground: 'hsl(var(--foreground))',
  			card: {
  				DEFAULT: 'hsl(var(--card))',
  				foreground: 'hsl(var(--card-foreground))'
  			},
  			popover: {
  				DEFAULT: 'hsl(var(--popover))',
  				foreground: 'hsl(var(--popover-foreground))'
  			},
  			primary: {
  				DEFAULT: 'hsl(var(--primary))',
  				light: 'hsl(var(--primary-light))',
  				foreground: 'hsl(var(--primary-foreground))'
  			},
  			secondary: {
  				DEFAULT: 'hsl(var(--secondary))',
  				light: 'hsl(var(--secondary-light))',
  				foreground: 'hsl(var(--secondary-foreground))'
  			},
  			muted: {
  				DEFAULT: 'hsl(var(--muted))',
  				foreground: 'hsl(var(--muted-foreground))'
  			},
  			accent: {
  				DEFAULT: 'hsl(var(--accent))',
  				foreground: 'hsl(var(--accent-foreground))'
  			},
  			destructive: {
  				DEFAULT: 'hsl(var(--destructive))',
  				foreground: 'hsl(var(--destructive-foreground))'
  			},
  			border: 'hsl(var(--border))',
  			input: 'hsl(var(--input))',
  			ring: 'hsl(var(--ring))',
  			chart: {
  				'1': 'hsl(var(--chart-1))',
  				'2': 'hsl(var(--chart-2))',
  				'3': 'hsl(var(--chart-3))',
  				'4': 'hsl(var(--chart-4))',
  				'5': 'hsl(var(--chart-5))'
  			}
  		},
  		borderRadius: {
  			lg: 'var(--radius)',
  			md: 'calc(var(--radius) - 2px)',
  			sm: 'calc(var(--radius) - 4px)',
  			// `site-*`: see lib/design/site-tokens.ts.
  			'site-btn': siteRadii.btn,
  			'site-badge': siteRadii.badge,
  			'site-card': siteRadii.card,
  			'site-panel': siteRadii.panel,
  		},
  		// See lib/design/motion-tokens.ts.
  		transitionTimingFunction: {
  			'site-out': cssEase('out'),
  			'site-in': cssEase('in'),
  			'site-in-out': cssEase('inOut'),
  		},
  		transitionDuration: {
  			'site-press': `${siteDuration.press}ms`,
  			'site-fast': `${siteDuration.fast}ms`,
  			'site-base': `${siteDuration.base}ms`,
  			'site-slow': `${siteDuration.slow}ms`,
  		},
  		keyframes: {
  			'site-pop': {
  				'0%': { transform: 'scale(.6)' },
  				'55%': { transform: 'scale(1.18)' },
  				'100%': { transform: 'scale(1)' }
  			},
  			'site-dwell': {
  				from: { transform: 'scaleX(0)' },
  				to: { transform: 'scaleX(1)' }
  			},
  			'site-ring': {
  				from: { strokeDasharray: '0, 100' }
  			},
  			'site-draw': {
  				from: { strokeDashoffset: '1' },
  				to: { strokeDashoffset: '0' }
  			},
  			impactBob: {
  				'0%, 100%': { transform: 'translateY(0)' },
  				'50%': { transform: 'translateY(-6px)' }
  			},
  			'accordion-down': {
  				from: {
  					height: '0'
  				},
  				to: {
  					height: 'var(--radix-accordion-content-height)'
  				}
  			},
  			'accordion-up': {
  				from: {
  					height: 'var(--radix-accordion-content-height)'
  				},
  				to: {
  					height: '0'
  				}
  			}
  		},
  		animation: {
  			'site-draw': `site-draw ${siteDuration.slow}ms ${cssEase('out')} both`,
  			'site-dwell': 'site-dwell 8s linear both',
  			'site-pop': `site-pop 320ms ${cssEase('out')}`,
  			'site-ring': `site-ring ${siteDuration.fill}ms ${cssEase('out')}`,
  			'accordion-down': 'accordion-down 0.2s ease-out',
  			'accordion-up': 'accordion-up 0.2s ease-out'
  		},
  		backgroundImage: {
			'logo': "url('logo.png')",
			'logo_white': "url('logo.png')",
  			'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
  			'gradient-conic':
  				'conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))',
  		},
  	}
  },
  plugins: [
    require("tailwindcss-animate"),
  ],
} satisfies Config;
