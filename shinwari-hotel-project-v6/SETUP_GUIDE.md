# Shinwari Hotel Web & Ordering System — Setup Guide

## Step 1: Supabase Setup (Free Tier — Data Only)
1. Go to [supabase.com](https://supabase.com) and create a new project.
2. Open **SQL Editor** -> **New Query**, paste the entire contents of `supabase/schema.sql`, and click **Run**.
3. Go to **Authentication -> Users -> Add User** and create an email/password account for **Admin & Receptionist** (you can create separate staff accounts if needed).
4. Go to **Project Settings -> API** and copy:
   - **Project URL** (`NEXT_PUBLIC_SUPABASE_URL`)
   - **anon public key** (`NEXT_PUBLIC_SUPABASE_ANON_KEY`)

## Step 2: Cloudinary Setup (Optional — Free, No Card Required for Admin Uploads)
1. Sign up at [cloudinary.com](https://cloudinary.com) (free, no credit card).
2. Go to **Settings -> Upload -> Upload Presets -> Add Upload Preset**.
3. Set **Signing Mode** to `Unsigned` and save the preset name.
4. Note your **Cloud Name** (`NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME`) and **Upload Preset** (`NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET`).
*(Note: You can also paste any direct image URL in `/admin` without Cloudinary).*

## Step 3: GitHub Upload
1. Extract `shinwari-hotel-web.zip` on your computer.
2. Create a new GitHub repository and upload all extracted files/folders (do NOT upload `node_modules/`).

## Step 4: Cloudflare Pages Deployment (Free, Unlimited Static Bandwidth)
1. Log in to [dash.cloudflare.com](https://dash.cloudflare.com) -> **Workers & Pages -> Create -> Pages -> Connect to Git**.
2. Select your GitHub repository.
3. Build Settings:
   - **Framework preset:** Next.js (Static HTML Export)
   - **Build command:** `npm run build`
   - **Build output directory:** `out`
4. Under **Environment Variables**, add:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` (optional)
   - `NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET` (optional)
5. Click **Save and Deploy**.

## Your Live Portal URLs
- **Customer Storefront:** `https://your-site.pages.dev/`
- **About Page:** `https://your-site.pages.dev/about`
- **Privacy Policy:** `https://your-site.pages.dev/privacy-policy`
- **Live Order Tracker:** `https://your-site.pages.dev/track`
- **Receptionist Live Desk:** `https://your-site.pages.dev/reception`
- **Rider Delivery App:** `https://your-site.pages.dev/rider`
- **Admin CMS & Reports:** `https://your-site.pages.dev/admin`
