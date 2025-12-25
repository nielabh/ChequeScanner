/**
 * Cheque Scanner App Logic
 * handles Camera, Gemini API, and Excel Export
 */

// App State
const state = {
    apiKey: localStorage.getItem('gemini_api_key') || '',
    modelName: localStorage.getItem('gemini_model_name') || 'gemini-1.5-flash',
    scannedItems: [],
    currentImageBase64: null
};

// DOM Elements
const els = {
    // Sections
    uploadSection: document.getElementById('upload-section'),
    loadingSection: document.getElementById('loading-section'),
    editorSection: document.getElementById('editor-section'),
    listSection: document.getElementById('list-section'),

    // Modals & inputs
    apiModal: document.getElementById('api-modal'),
    apiKeyInput: document.getElementById('api-key-input'),
    modelNameInput: document.getElementById('model-name-input'),
    saveApiBtn: document.getElementById('save-api-key'),
    settingsBtn: document.getElementById('settings-btn'),

    // Camera
    cameraInput: document.getElementById('camera-input'),
    imagePreview: document.getElementById('image-preview'),

    // Form
    form: document.getElementById('data-form'),
    fields: {
        bankName: document.getElementById('field-bank-name'),
        date: document.getElementById('field-date'),
        chequeNum: document.getElementById('field-cheque-num'),
        amount: document.getElementById('field-amount'),
        issuer: document.getElementById('field-issuer'),
        invoiceNum: document.getElementById('field-invoice-num')
    },
    discardBtn: document.getElementById('discard-btn'),

    // List
    scannedList: document.getElementById('scanned-list'),
    countBadge: document.getElementById('count-badge'),
    downloadBtn: document.getElementById('download-excel-btn'),
    scanNewBtn: document.getElementById('scan-new-btn'),

    // Utils
    toast: document.getElementById('toast'),
    loadingText: document.getElementById('loading-text')
};

// --- Initialization ---

function init() {
    checkApiKey();
    renderList();
    bindEvents();

    // Set initial model value in input
    if (els.modelNameInput) {
        els.modelNameInput.value = state.modelName;
    }
}

function checkApiKey() {
    if (!state.apiKey) {
        els.apiModal.classList.remove('hidden');
    } else {
        els.apiModal.classList.add('hidden');
    }
}

function bindEvents() {
    // Settings
    els.saveApiBtn.addEventListener('click', () => {
        const key = els.apiKeyInput.value.trim();
        const model = els.modelNameInput.value.trim() || 'gemini-1.5-flash';

        if (key) {
            state.apiKey = key;
            state.modelName = model;
            localStorage.setItem('gemini_api_key', key);
            localStorage.setItem('gemini_model_name', model);
            els.apiModal.classList.add('hidden');
            showToast('Settings Saved');
        }
    });

    els.settingsBtn.addEventListener('click', () => {
        els.apiKeyInput.value = state.apiKey;
        els.modelNameInput.value = state.modelName;
        els.apiModal.classList.remove('hidden');
    });

    // File Upload / Camera
    els.cameraInput.addEventListener('change', handleFileUpload);
    document.getElementById('gallery-input').addEventListener('change', handleFileUpload);

    // Form
    els.discardBtn.addEventListener('click', () => showSection('list'));
    els.form.addEventListener('submit', handleSaveItem);

    // List Actions
    els.scanNewBtn.addEventListener('click', () => {
        // Decide whether to use live camera or file
        // For now, let's default to file picker click if they tap FAB
        // Or we could open the camera overlay
        els.cameraInput.value = '';
        els.cameraInput.click();
    });

    els.downloadBtn.addEventListener('click', exportToExcel);

    // Live Camera Logic
    const startCameraBtn = document.getElementById('start-camera-btn');
    const closeCameraBtn = document.getElementById('close-camera');
    const captureBtn = document.getElementById('capture-btn');
    const cameraSection = document.getElementById('camera-section');
    const video = document.getElementById('camera-feed');
    const canvas = document.getElementById('camera-canvas');
    let stream = null;

    if (startCameraBtn) {
        startCameraBtn.addEventListener('click', async () => {
            try {
                stream = await navigator.mediaDevices.getUserMedia({
                    video: { facingMode: 'environment' }
                });
                video.srcObject = stream;
                cameraSection.classList.remove('hidden');
            } catch (err) {
                console.warn("Camera access failed (likely no HTTPS), falling back to native input.", err);
                alert("Live Camera unavailable (needs HTTPS). Opening standard camera...");
                els.cameraInput.click();
            }
        });
    }

    if (closeCameraBtn) {
        closeCameraBtn.addEventListener('click', stopCamera);
    }

    if (captureBtn) {
        captureBtn.addEventListener('click', () => {
            // Capture frame
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

            // Converting to file-like object to reuse handleFileUpload logic would be ideal
            // But handleFileUpload expects an event with files.
            // Let's manually trigger the scan flow
            const base64 = canvas.toDataURL('image/jpeg');
            stopCamera();
            processBase64Image(base64);
        });
    }

    function stopCamera() {
        if (stream) {
            stream.getTracks().forEach(track => track.stop());
            stream = null;
        }
        cameraSection.classList.add('hidden');
    }



    // Fetch Models logic

    // Fetch Models logic
    document.getElementById('fetch-models-btn').addEventListener('click', async (e) => {
        const btn = e.target;
        const previousText = btn.textContent;
        const key = els.apiKeyInput.value.trim();

        if (!key) {
            alert("Please enter API Key first");
            return;
        }

        btn.textContent = "Fetching...";
        btn.disabled = true;

        try {
            const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${key}`);
            if (!response.ok) throw new Error("Failed to fetch models");

            const data = await response.json();
            const suggestions = document.getElementById('model-suggestions');
            suggestions.innerHTML = ''; // Clear defaults

            let count = 0;
            data.models.forEach(model => {
                if (model.supportedGenerationMethods && model.supportedGenerationMethods.includes("generateContent")) {
                    const option = document.createElement('option');
                    // model.name usually looks like "models/gemini-pro"
                    const name = model.name.replace('models/', '');
                    option.value = name;
                    suggestions.appendChild(option);
                    count++;
                }
            });

            alert(`Found ${count} compatible models! Click the text box to see them.`);

        } catch (err) {
            console.error(err);
            alert("Error fetching models. Check your API Key.");
        } finally {
            btn.textContent = previousText;
            btn.disabled = false;
        }
    });
}

// --- Core Logic ---

async function handleFileUpload(e) {
    const file = e.target.files[0];
    if (!file) return;

    // 1. Convert to Base64
    const base64 = await fileToBase64(file);
    processBase64Image(base64);
}

// Refactored to separate Base64 processing from File Event
async function processBase64Image(base64) {
    state.currentImageBase64 = base64;
    els.imagePreview.src = base64;
    showSection('loading');
    els.loadingText.textContent = "Analyzing Cheque...";

    try {
        const data = await analyzeImageWithGemini(base64);
        if (data) {
            populateForm(data);
            showSection('editor');
        } else {
            throw new Error("No data returned");
        }
    } catch (err) {
        console.error(err);
        let errorMsg = err.message || "Unknown Error";
        if (errorMsg.includes('404') || errorMsg.includes('not found')) {
            errorMsg += ". Try changing the Model Name in settings.";
        }
        alert(`Error scanning image: ${errorMsg}`);
        showSection('upload');
    }
}

async function analyzeImageWithGemini(base64Image) {
    // Remove data:image/jpeg;base64, prefix if present
    const cleanBase64 = base64Image.split(',')[1];

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${state.modelName}:generateContent?key=${state.apiKey}`;

    const prompt = `
        Analyze this cheque image. Extract the following details as a JSON object:
        {
            "bankName": "Name of the Bank (usually top left)",
            "date": "Date written on cheque (DD/MM/YYYY)",
            "chequeNumber": "Cheque Number (usually bottom, 6 digits)",
            "amount": "The numeric amount written in the box",
            "issuerName": "Name of the account holder/issuer found below the amount box or near signature"
        }
        Return ONLY valid JSON.
    `;

    const payload = {
        contents: [{
            parts: [
                { text: prompt },
                { inline_data: { mime_type: "image/jpeg", data: cleanBase64 } }
            ]
        }]
    };

    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });

    if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error?.message || 'API request failed');
    }

    const data = await response.json();
    const textResponse = data.candidates[0].content.parts[0].text;

    // Clean code blocks if Gemini returns them despite instructions
    const jsonStr = textResponse.replace(/```json/g, '').replace(/```/g, '').trim();

    return JSON.parse(jsonStr);
}

function populateForm(data) {
    els.fields.bankName.value = data.bankName || '';
    els.fields.date.value = data.date || '';
    els.fields.chequeNum.value = data.chequeNumber || '';
    els.fields.amount.value = data.amount || '';
    els.fields.issuer.value = data.issuerName || '';
    els.fields.invoiceNum.value = ''; // Manual field, start empty
}

function handleSaveItem(e) {
    e.preventDefault();

    const item = {
        id: Date.now(),
        bankName: els.fields.bankName.value,
        date: els.fields.date.value,
        chequeNumber: els.fields.chequeNum.value,
        amount: els.fields.amount.value,
        issuerName: els.fields.issuer.value,
        invoiceNumber: els.fields.invoiceNum.value,
        scannedAt: new Date().toLocaleString()
    };

    state.scannedItems.push(item);
    renderList();
    showSection('list');
    showToast('Cheque details saved!');
}

function renderList() {
    els.scannedList.innerHTML = '';

    if (state.scannedItems.length === 0) {
        els.scannedList.innerHTML = '<div class="empty-state">No cheques scanned yet. Top + to start.</div>';
        els.downloadBtn.disabled = true;

        // If empty and not in editor/loading, show upload/list help
        if (els.uploadSection.classList.contains('hidden') &&
            els.editorSection.classList.contains('hidden') &&
            els.loadingSection.classList.contains('hidden')) {
            // Initial state logic could go here
        }
    } else {
        els.downloadBtn.disabled = false;
        state.scannedItems.forEach((item, index) => {
            const div = document.createElement('div');
            div.className = 'list-item';
            div.innerHTML = `
                    <h4>${item.bankName || 'Unknown Bank'}</h4>
                    <span class="item-subs">${item.date} • #${item.chequeNumber}</span>
                    <div style="font-size:0.8rem; color:#666; margin-top:0.25rem;">Inv: ${item.invoiceNumber || '-'}</div>
                </div>
                <div class="item-amt">
                    ${item.amount} <br>
                    <small style="color:#666; font-weight:normal;">${item.issuerName}</small>
                </div>
            `;
            els.scannedList.appendChild(div);
        });
    }

    els.countBadge.textContent = state.scannedItems.length;
}

function exportToExcel() {
    if (state.scannedItems.length === 0) return;

    // Create Worksheet
    const ws = XLSX.utils.json_to_sheet(state.scannedItems);

    // Create Workbook
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Cheques");

    // Save File
    XLSX.writeFile(wb, `Cheque_Scan_Report_${Date.now()}.xlsx`);
    showToast('Excel Downloaded!');
}

// --- Helpers ---

function showSection(sectionId) {
    // Hide all
    els.uploadSection.classList.add('hidden');
    els.loadingSection.classList.add('hidden');
    els.editorSection.classList.add('hidden');
    els.listSection.classList.add('hidden');

    // Show target
    if (sectionId === 'upload') els.uploadSection.classList.remove('hidden');
    if (sectionId === 'loading') els.loadingSection.classList.remove('hidden');
    if (sectionId === 'editor') els.editorSection.classList.remove('hidden');
    if (sectionId === 'list') {
        els.listSection.classList.remove('hidden');
        renderList();
        // If list is empty, maybe show helper or allow FAB to shine
    }
}

function fileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(reader.result);
        reader.onerror = error => reject(error);
    });
}

function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove('hidden');
    setTimeout(() => {
        els.toast.classList.add('hidden');
    }, 3000);
}

// Start
init();
// Initially show list if items exist, else upload logic (handled by list count == 0 UI mostly, but let's default to list view which has the FAB)
showSection('list');
