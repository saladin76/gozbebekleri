# Self-hosted site fonts

The public site reads in **Tajawal** (Arabic) and **Plus Jakarta Sans** (Latin),
the pair the association already designs its social posts with, plus **Amiri**
for Quran verses and hadith. The dashboard keeps **Poppins** and **Noto Kufi
Arabic**.

Tajawal is shipped as its *Arabic subset*: no Latin letters, no digits. A
browser picks a font per character, so every Latin word and every price in an
Arabic page falls through to Plus Jakarta Sans by itself — which is the pairing
the designs use. Plus Jakarta Sans is shipped as two faces, `latin` and
`latin-ext`, because the first has no ğ ş İ ı; Turkish pages fall through to the
second for those letters alone. Both of these fallbacks are what the
`brand` stack in `tailwind.config.ts` is for.

**Readex Pro** is no longer referenced by any code. Its file is kept here so the
earlier look is one line away.


Poppins (400, 500, 600, 700) and Noto Kufi Arabic (variable 100–900) are the existing site families. Readex Pro (variable 160–700) and Amiri (400) joined them after a production deploy failed on 2026-12-26: they were still loaded through `next/font/google`, which downloads the font at build time, and the build died on `module-not-found` for the generated readex_pro module CSS. Nothing in the site had changed — the same commit had already built fine as a preview minutes earlier. With every family self-hosted, no build depends on Google's servers any more.

Files come from the official google/fonts repository, distributed under the adjacent SIL Open Font License files. They were converted losslessly from TTF to WOFF2 with fontTools (no glyph subsetting). This removes build-time network access and the Next font loader failure on extensionless Google Fonts URLs.

Readex Pro keeps its two axes; `HEXP` stays at its default of 0, which is the shape Google served for the weights the site uses. Coverage was checked after conversion for Arabic letters, marks and Arabic-Indic digits, the ornate parentheses used around verses, and the Latin diacritics the site's eight locales need (Turkish ş ğ İ ı among them).

## Sources and checksums

- Poppins-Regular.woff2
  - Source: https://raw.githubusercontent.com/google/fonts/main/ofl/poppins/Poppins-Regular.ttf
  - Source TTF SHA-256: 7e65201e9b79159e2300267cc885e16c8dcef2424cdfa09a29bfb0980a94a7ba
  - WOFF2 SHA-256: f8cf66763a4c829064af57c05f322af874b05923629e96b8144c02b1eb4ce37b
- Poppins-Medium.woff2
  - Source: https://raw.githubusercontent.com/google/fonts/main/ofl/poppins/Poppins-Medium.ttf
  - Source TTF SHA-256: 90373e7d838d32468438fc3e152dca0bdb12edcab99ea639f158790b1ba1fd05
  - WOFF2 SHA-256: 53adcec82607c645b65fc7a4a6b4f7c1b256f74e158397b703a0d75f9d4f9c74
- Poppins-SemiBold.woff2
  - Source: https://raw.githubusercontent.com/google/fonts/main/ofl/poppins/Poppins-SemiBold.ttf
  - Source TTF SHA-256: d3bf1bdaf0550e83da9ac0b1d1d9fe6db086835a83aa28578e609a394b9a0286
  - WOFF2 SHA-256: 789272fcccdc7d24e4d4917bce9b75304faa7d47d1bbe87557698cf20e7fad1d
- Poppins-Bold.woff2
  - Source: https://raw.githubusercontent.com/google/fonts/main/ofl/poppins/Poppins-Bold.ttf
  - Source TTF SHA-256: 983676516167748b74de6f4771fb384c664fd913acb8b471122ecacf5da5ea6c
  - WOFF2 SHA-256: b074e0b223ba3f5488b426c25623f6510db6eff367a6a421b45c053cf73c1ab0
- NotoKufiArabic-Variable.woff2
  - Source: https://raw.githubusercontent.com/google/fonts/main/ofl/notokufiarabic/NotoKufiArabic%5Bwght%5D.ttf
  - Source TTF SHA-256: 494f6b61469d7a02a2d63f0fc4930bb007388d8cfe551de5eb98354e100889f3
  - WOFF2 SHA-256: 1481a2fb730f5120e600b7d84c8e25feaa742a3ad6c2977991953528956401d5
- ReadexPro-Variable.woff2
  - Source: https://raw.githubusercontent.com/google/fonts/main/ofl/readexpro/ReadexPro%5BHEXP,wght%5D.ttf
  - Source TTF SHA-256: 268bba7e1e8f3b14d798b3fb0e40ebaa3fc39308c9ac0020e2faf6df181cc30e
  - WOFF2 SHA-256: 6c06bb13921db20ae97321d1c96e10d0c14939de39194588c61a216a3610f353
- Amiri-Regular.woff2
  - Source: https://raw.githubusercontent.com/google/fonts/main/ofl/amiri/Amiri-Regular.ttf
  - Source TTF SHA-256: ab391c4147d054c48976e98322ad0eefe1427aa0e0502a12a4c75d80a70cfcd7
  - WOFF2 SHA-256: 6c76ab27cdb086d9c3ceca362ae6150bc8fd5c9b7dd21e09cca626eada2e8ca8
- poppins-OFL.txt: https://raw.githubusercontent.com/google/fonts/main/ofl/poppins/OFL.txt
- notokufiarabic-OFL.txt: https://raw.githubusercontent.com/google/fonts/main/ofl/notokufiarabic/OFL.txt
- readexpro-OFL.txt: https://raw.githubusercontent.com/google/fonts/main/ofl/readexpro/OFL.txt
- amiri-OFL.txt: https://raw.githubusercontent.com/google/fonts/main/ofl/amiri/OFL.txt
- Tajawal-400.woff2
  - Source: @fontsource/tajawal 6.0.0, file `files/tajawal-arabic-400-normal.woff2` (npm; built from google/fonts ofl/tajawal)
  - WOFF2 SHA-256: 39b223eba8ef07f78bc62ac5053e671550f4408e68c0d56231b35720841c4d20
- Tajawal-500.woff2
  - Source: @fontsource/tajawal 6.0.0, file `files/tajawal-arabic-500-normal.woff2` (npm; built from google/fonts ofl/tajawal)
  - WOFF2 SHA-256: de6c06aa9005fb3fc353c6ebf5838979299ba6f9e2af4d4fb48585a222faa45d
- Tajawal-700.woff2
  - Source: @fontsource/tajawal 6.0.0, file `files/tajawal-arabic-700-normal.woff2` (npm; built from google/fonts ofl/tajawal)
  - WOFF2 SHA-256: b85f61b28fc1fb4d0ca5239a893c4dfd649c0569761e061c2a0b5b3c8e44f39b
- Tajawal-800.woff2
  - Source: @fontsource/tajawal 6.0.0, file `files/tajawal-arabic-800-normal.woff2` (npm; built from google/fonts ofl/tajawal)
  - WOFF2 SHA-256: bbe8016791f1dfb0f21db2a273b7d8faaab13f299fa6b288502b6cc7ee2ffbf3
- PlusJakartaSans-400.woff2
  - Source: @fontsource/plus-jakarta-sans 6.0.0, file `files/plus-jakarta-sans-latin-400-normal.woff2`
  - WOFF2 SHA-256: d48a2f5ab82cc8583576688b2d06b8dbfd9fe9cbe276dbad06aa697a12a068cc
- PlusJakartaSans-ext-400.woff2
  - Source: @fontsource/plus-jakarta-sans 6.0.0, file `files/plus-jakarta-sans-latin-ext-400-normal.woff2`
  - WOFF2 SHA-256: 97db376aca2ba7f5c41929a7634ee947c930fb42c19569c29815940c71ab5932
- PlusJakartaSans-500.woff2
  - Source: @fontsource/plus-jakarta-sans 6.0.0, file `files/plus-jakarta-sans-latin-500-normal.woff2`
  - WOFF2 SHA-256: 8ad8eb6b68857d320a886f010ecbc4f0a4475f8a65f02e107985f2943b08f8b7
- PlusJakartaSans-ext-500.woff2
  - Source: @fontsource/plus-jakarta-sans 6.0.0, file `files/plus-jakarta-sans-latin-ext-500-normal.woff2`
  - WOFF2 SHA-256: e3b12ca44dc196cf14e6f2981adea10425b142e4f53f9e9aeddf95c8334a89b5
- PlusJakartaSans-600.woff2
  - Source: @fontsource/plus-jakarta-sans 6.0.0, file `files/plus-jakarta-sans-latin-600-normal.woff2`
  - WOFF2 SHA-256: 72393f425ebfb1ca10bf0fab0cdf1648c230b74d63e070d393fda55a215cf969
- PlusJakartaSans-ext-600.woff2
  - Source: @fontsource/plus-jakarta-sans 6.0.0, file `files/plus-jakarta-sans-latin-ext-600-normal.woff2`
  - WOFF2 SHA-256: 2ae2b63b2d7242a326a5c268064815823489a257ccf942e4908c6afd6c055bac
- PlusJakartaSans-700.woff2
  - Source: @fontsource/plus-jakarta-sans 6.0.0, file `files/plus-jakarta-sans-latin-700-normal.woff2`
  - WOFF2 SHA-256: 9216e2b0525419a8c26a6578184648c4dca5127b3b8e5db4e325a8b354d2b481
- PlusJakartaSans-ext-700.woff2
  - Source: @fontsource/plus-jakarta-sans 6.0.0, file `files/plus-jakarta-sans-latin-ext-700-normal.woff2`
  - WOFF2 SHA-256: 5dc882c826b8806e489a708da87e5961223b655f65540741d5005f45ecdb7a67
- PlusJakartaSans-800.woff2
  - Source: @fontsource/plus-jakarta-sans 6.0.0, file `files/plus-jakarta-sans-latin-800-normal.woff2`
  - WOFF2 SHA-256: 39a290e50f95b67a05cb188d3a8b9fed49867f38dae2dfe032a55bbcd3773f18
- PlusJakartaSans-ext-800.woff2
  - Source: @fontsource/plus-jakarta-sans 6.0.0, file `files/plus-jakarta-sans-latin-ext-800-normal.woff2`
  - WOFF2 SHA-256: 5322ea6c75c611b9f6b6c32da46a3a8adf5bc1eec6a4124518ce26722c312436