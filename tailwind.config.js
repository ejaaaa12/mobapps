/** @type {import('tailwindcss').Config} */
module.exports = {
    content: [
        "./app/**/*.{js,ts,jsx,tsx,mdx}",
        "./pages/**/*.{js,ts,jsx,tsx,mdx}",
        "./components/**/*.{js,ts,jsx,tsx,mdx}",
    ],
    theme: {
        extend: {
            colors: {
                mobcoms: {
                    yellow: '#FFC107',
                    white: '#FFFFFF',
                    dark: '#212121',
                },
            },
        },
    },
    plugins: [],
};