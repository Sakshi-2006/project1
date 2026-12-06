# Project1

A community discussion platform built with Next.js, React, TypeScript, Tailwind CSS, and Supabase.

## Live App

The live deployment URL is not available in the repository metadata yet. Once the app is deployed, add the URL here:

**Live App:** [Open Project1](https://github.com/Sakshi-2006/project1)

## Features

- Browse community posts
- Filter discussions by category or tag
- Sort posts by hot or newest
- Create new posts
- Upvote and downvote posts
- Report posts for moderator review
- Supabase authentication and data storage

## Tech Stack

- Next.js 13
- React 18
- TypeScript
- Tailwind CSS
- Supabase
- Radix UI
- Lucide React
- Netlify

## Getting Started

### Prerequisites

- Node.js 18 or later
- npm
- A Supabase project

### Installation

1. Clone the repository:

```bash
git clone https://github.com/Sakshi-2006/project1.git
cd project1
```

2. Install dependencies:

```bash
npm install
```

3. Create a `.env.local` file and add your Supabase environment variables:

```bash
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
```

4. Start the development server:

```bash
npm run dev
```

5. Open `http://localhost:3000` in your browser.

## Available Scripts

- `npm run dev` starts the development server
- `npm run build` creates a production build
- `npm start` runs the production server
- `npm run lint` runs lint checks
- `npm run typecheck` runs the TypeScript checker

## Project Structure

- `app` - Next.js routes and pages
- `components` - Shared React components
- `hooks` - Custom React hooks
- `lib` - Supabase, types, and utility code
- `supabase` - Database migrations and Supabase configuration

## Deployment

The repository includes `netlify.toml` and the Netlify Next.js plugin. The app can be deployed to Netlify after configuring the required Supabase environment variables.

## License

No license has been specified for this project.
