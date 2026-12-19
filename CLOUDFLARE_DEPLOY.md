# RESTART AI — Cloudflare Pages Deployment Guide

এই গাইডটি অনুসরণ করে মাত্র কয়েক মিনিটে **RESTART AI** ওয়েব অ্যাপটি Cloudflare Pages-এ লাইভ করতে পারবেন।

## ১. বিল্ড তৈরি করুন
```bash
npm install
npm run build
```
এটি `dist/` ফোল্ডারে স্ট্যাটিক অ্যাপ তৈরি করবে। API রুটগুলো অটোমেটিক `functions/api/[[path]].ts` থেকে Cloudflare Edge Function হিসেবে চলবে।

## ২. Cloudflare-এ ডিপ্লয় করুন
```bash
npx wrangler login
npx wrangler pages deploy dist --project-name=restart-ai
```
অথবা GitHub রিপোজিটরি যুক্ত করে Cloudflare Dashboard → **Workers & Pages → Create → Pages** নির্বাচন করুন:
- **Build command:** `npm run build`
- **Build output directory:** `dist`

## ৩. `GEMINI_API_KEY` সিক্রেট সেট করুন (সবচেয়ে জরুরি)
```bash
npx wrangler pages secret put GEMINI_API_KEY --project-name=restart-ai
```
অথবা Dashboard → **Settings → Environment variables → Production**-এ গিয়ে `GEMINI_API_KEY` নাম দিয়ে **Encrypted** হিসেবে আপনার Gemini API key যোগ করুন এবং রি-ডিপ্লয় করুন।

## ৪. প্রতি ইউজারে বেশি লিমিট পাওয়ার উপায়
- অ্যাপে ইতিমধ্যেই **সার্ভার-সাইড শেয়ার্ড ক্যাশিং** এবং **ব্রাউজার লোকাল ক্যাশ** চালু আছে—জনপ্রিয় প্রশ্ন বারবার করলে **০টি অতিরিক্ত API কল** খরচ হয়।
- বাংলা ভয়েসওভার স্বয়ংক্রিয়ভাবে ফাস্ট MP3 ফলব্যাক ব্যবহার করে, তাই TTS ডেইলি লিমিটে আটকে যাবে না।
- অনেক বেশি নতুন ইউজারের জন্য আনলিমিটেড প্রায়-হাই RPM/RPD পেতে [Google AI Studio](https://aistudio.google.com/)-তে আপনার `GEMINI_API_KEY` প্রজেক্টে **Pay-as-you-go billing** চালু করে নিন (Free Tier-এ দৈনিক রিকোয়েস্ট অনেক সীমিত থাকে)।
