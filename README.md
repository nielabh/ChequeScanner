# Cheque Scanner AI 📸

A mobile-friendly web app that uses Google Gemini AI to scan, extract, and digitize cheque data directly from your camera.

## Features
- **AI-Powered Extraction**: Uses Gemini Flash 1.5 to read handwriting and printed text.
- **Mobile First**: Home-screen ready design with direct camera cleaning.
- **Data Export**: Downloads all scanned data as an Excel (.xlsx) file.
- **Privacy Focused**: Uses your own API key; no backend server required.

## How to Use
1.  Open the app.
2.  Enter your [Gemini API Key](https://aistudio.google.com/app/apikey).
3.  Tap the Camera icon to snap a cheque.
4.  Verify the extracted details (Bank, Date, Amount, etc.).
5.  Add an **Invoice Number** or **Issuer Name** if needed.
6.  Export your batch to Excel.

## Setup
Simply open `index.html` in a browser or host it on GitHub Pages.
For local tracking, use a live server (VS Code) or Python:
```bash
python -m http.server
```
