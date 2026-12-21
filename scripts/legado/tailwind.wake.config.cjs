/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./dist/**/*.html",
    "./dist/js/app.js"
  ],
  corePlugins: {
    preflight: false
  },
  theme: {
    extend: {
      colors: {
        meli: '#FFE600',
        'meli-hover': '#F5DC00',
        'meli-text': '#2D3277'
      }
    }
  },
  safelist: [
    'z-[60]', 'z-[70]', 'focus:ring-0', 'empty:hidden',
    'bg-gradient-to-r', 'bg-gradient-to-b',
    'h-[440px]', 'md:h-[440px]', 'w-[600px]', 'h-[360px]', 'w-[72px]', 'h-[72px]',
    'hover:bg-red-100', 'mt-12', 'h-4', 'opacity-85', 'hover:opacity-100',
    'text-emerald-400', 'hover:text-emerald-300', 'border-zinc-800/80',
    'hover:bg-meli', 'hover:text-meli-text'
  ]
};