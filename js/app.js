// ==========================================
// VARIABLES GLOBALES
// ==========================================

let allBooks = [];
let currentBook = null;
let savedBooks = [];
let currentImageURL = null;
let currentImageBase64 = null;

// ==========================================
// CONFIGURACIÓN DEL AGENTE — Azure AI Foundry
// ==========================================

const AI_CONFIG = {
    apiKey: "YOUR_AZURE_AI_API_KEY_HERE", // Do not commit actual API keys to GitHub
    deployment: "gpt-4.1",
    apiVersion: "2025-01-01-preview",
    // Endpoint Azure AI Foundry — chat completions
    endpoint: "https://libreria-resource.services.ai.azure.com/openai/deployments/gpt-4.1/chat/completions?api-version=2025-01-01-preview"
};

const SYSTEM_PROMPT = `Eres BookAgent, un agente experto en literatura con capacidad de visión avanzada.
Tu tarea es analizar imágenes de portadas de libros y proporcionar información completa y precisa.

Analiza la imagen con detalle: portada, tipografía, ilustraciones, colores, ISBN, nombre del autor visible, etc.
Si no puedes identificar el libro con certeza, proporciona tu mejor estimación e indica el nivel de confianza.

Responde ÚNICAMENTE con un objeto JSON válido sin texto adicional, sin bloques de código markdown:
{
  "confianza": "alta|media|baja",
  "titulo": "Título del libro",
  "autor": "Nombre completo del autor",
  "anioEdicion": "Año de publicación",
  "genero": "Género literario",
  "valoracion": 4.5,
  "sinopsis": "Sinopsis de 3-4 oraciones",
  "temasClaves": ["tema1", "tema2", "tema3", "tema4"],
  "estructura": "Descripción de la estructura narrativa",
  "traducciones": 45,
  "impacto": "Impacto cultural y literario",
  "citaDestacada": "Una cita memorable del libro",
  "librosRelacionados": ["Libro relacionado 1", "Libro relacionado 2", "Libro relacionado 3"],
  "notaDeteccion": "Nota sobre la identificación o advertencia si no es segura"
}`;

// ==========================================
// INICIALIZACIÓN
// ==========================================

document.addEventListener('DOMContentLoaded', function () {
    loadBooks();
    initializeEventListeners();
    loadSavedBooks();
    renderAllBooks();
});

// ==========================================
// CARGAR DATOS LOCALES (fallback)
// ==========================================

function loadBooks() {
    fetch('data/books.json')
        .then(r => r.json())
        .then(data => { allBooks = data; })
        .catch(e => console.warn('Sin datos locales:', e));
}

// ==========================================
// EVENT LISTENERS
// ==========================================

function initializeEventListeners() {
    const dropZone = document.getElementById('dropZone');
    const fileInput = document.getElementById('fileInput');

    dropZone.addEventListener('click', () => fileInput.click());
    dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('dragover'); });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('dragover');
        if (e.dataTransfer.files.length > 0) handleFileSelection(e.dataTransfer.files[0]);
    });
    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) handleFileSelection(e.target.files[0]);
    });

    document.getElementById('analyzeBtn').addEventListener('click', identifyBookWithAI);
    document.getElementById('resetBtn').addEventListener('click', resetForm);
    document.getElementById('saveBtn').addEventListener('click', saveBook);
    document.getElementById('closePreview').addEventListener('click', closePreview);

    document.querySelectorAll('.nav-link').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            navigateTo(link.getAttribute('href'));
        });
    });
}

// ==========================================
// MANEJO DE ARCHIVOS
// ==========================================

function handleFileSelection(file) {
    if (!file.type.startsWith('image/')) { alert('Por favor selecciona una imagen'); return; }
    const reader = new FileReader();
    reader.onload = function (e) {
        currentImageURL = e.target.result;
        currentImageBase64 = e.target.result.split(',')[1];
        document.getElementById('previewImg').src = e.target.result;
        document.getElementById('imagePreview').classList.remove('hidden');
    };
    reader.readAsDataURL(file);
    currentBook = null;
}

function closePreview() {
    document.getElementById('imagePreview').classList.add('hidden');
    document.getElementById('fileInput').value = '';
    currentImageURL = null;
    currentImageBase64 = null;
}

// ==========================================
// AGENTE DE IA — Azure AI Foundry (GPT-4.1)
// ==========================================

async function identifyBookWithAI() {
    if (!currentImageBase64) {
        alert('Por favor selecciona una imagen primero');
        return;
    }

    // Detectar tipo MIME
    const mimeMatch = currentImageURL.match(/^data:([^;]+);base64,/);
    const mimeType = (mimeMatch && ['image/jpeg','image/png','image/gif','image/webp'].includes(mimeMatch[1]))
        ? mimeMatch[1] : 'image/jpeg';

    showLoading();

    try {
        // Llamada a Azure AI Foundry — formato OpenAI compatible
        const response = await fetch(AI_CONFIG.endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'api-key': AI_CONFIG.apiKey
            },
            body: JSON.stringify({
                messages: [
                    {
                        role: 'system',
                        content: SYSTEM_PROMPT
                    },
                    {
                        role: 'user',
                        content: [
                            {
                                type: 'image_url',
                                image_url: {
                                    url: `data:${mimeType};base64,${currentImageBase64}`,
                                    detail: 'high'
                                }
                            },
                            {
                                type: 'text',
                                text: 'Analiza esta imagen e identifica el libro. Responde únicamente con el JSON solicitado, sin markdown.'
                            }
                        ]
                    }
                ],
                max_tokens: 1500,
                temperature: 0.2
            })
        });

        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            const msg = err.error?.message || err.message || `Error HTTP ${response.status}: ${response.statusText}`;
            throw new Error(msg);
        }

        const data = await response.json();

        // Extraer texto — formato OpenAI
        const rawText = data.choices?.[0]?.message?.content || '';

        if (!rawText) throw new Error('El agente no devolvió contenido. Intenta de nuevo.');

        const bookInfo = parseBookInfoFromAI(rawText);
        hideLoading();
        displayAIBookInfo(bookInfo);

    } catch (error) {
        hideLoading();
        console.error('Error agente IA (Azure):', error);
        showAIError(error.message);
    }
}

// ==========================================
// PARSEAR RESPUESTA DEL AGENTE
// ==========================================

function parseBookInfoFromAI(rawText) {
    let jsonStr = rawText.trim()
        .replace(/```json\s*/gi, '')
        .replace(/```\s*/g, '')
        .trim();

    const match = jsonStr.match(/\{[\s\S]*\}/);
    if (match) jsonStr = match[0];

    let parsed;
    try {
        parsed = JSON.parse(jsonStr);
    } catch (e) {
        console.error('JSON inválido recibido:', rawText);
        throw new Error('El agente devolvió un formato inesperado. Intenta con otra imagen o ángulo de la portada.');
    }

    return {
        titulo: parsed.titulo || 'Título no identificado',
        autor: parsed.autor || 'Autor desconocido',
        anioEdicion: parsed.anioEdicion || 'Desconocido',
        genero: parsed.genero || 'Literatura',
        valoracion: parseFloat(parsed.valoracion) || 4.0,
        sinopsis: parsed.sinopsis || 'Sinopsis no disponible.',
        temasClaves: Array.isArray(parsed.temasClaves) ? parsed.temasClaves : ['Literatura'],
        estructura: parsed.estructura || 'No especificada',
        traducciones: parseInt(parsed.traducciones) || 0,
        impacto: parsed.impacto || '',
        citaDestacada: parsed.citaDestacada || '',
        librosRelacionados: Array.isArray(parsed.librosRelacionados) ? parsed.librosRelacionados : [],
        confianza: parsed.confianza || 'media',
        notaDeteccion: parsed.notaDeteccion || '',
        esResultadoIA: true
    };
}

// ==========================================
// MOSTRAR INFO DEL LIBRO (IA)
// ==========================================

function displayAIBookInfo(bookInfo) {
    currentBook = bookInfo;
    document.getElementById('imagePreview').classList.add('hidden');
    document.getElementById('upload-section').classList.add('hidden');
    document.getElementById('results-section').classList.remove('hidden');

    if (currentImageURL) document.getElementById('bookImage').src = currentImageURL;

    document.getElementById('bookTitulo').textContent = bookInfo.titulo;
    document.getElementById('bookAutor').textContent = bookInfo.autor;
    document.getElementById('bookAnio').textContent = bookInfo.anioEdicion;
    document.getElementById('bookGenero').textContent = bookInfo.genero;
    document.getElementById('bookValoracion').innerHTML = generateStars(bookInfo.valoracion);
    document.getElementById('bookSinopsis').textContent = bookInfo.sinopsis;

    const tl = document.getElementById('bookTemas');
    tl.innerHTML = '';
    bookInfo.temasClaves.forEach(t => {
        const li = document.createElement('li');
        li.textContent = t;
        tl.appendChild(li);
    });

    document.getElementById('bookEstructura').textContent = bookInfo.estructura;
    document.getElementById('bookTraducciones').textContent =
        bookInfo.traducciones > 0 ? `${bookInfo.traducciones}+ idiomas` : 'No disponible';
    document.getElementById('bookImpacto').textContent = bookInfo.impacto;
    document.getElementById('bookCita').textContent = bookInfo.citaDestacada || '';

    addAIConfidenceBadge(bookInfo);

    // Libros relacionados (títulos sugeridos por IA)
    const container = document.getElementById('relatedBooks');
    container.innerHTML = '';
    (bookInfo.librosRelacionados || []).forEach(title => {
        const card = document.createElement('div');
        card.className = 'related-book-card';
        card.innerHTML = `
            <div style="width:60px;height:80px;background:linear-gradient(135deg,#0078d4,#005a9e);
                        border-radius:4px;display:flex;align-items:center;justify-content:center;
                        font-size:24px;flex-shrink:0;">📚</div>
            <div class="related-book-card-info">
                <div class="related-book-card-title">${title}</div>
                <div class="related-book-card-author">Sugerido por Azure AI</div>
            </div>`;
        container.appendChild(card);
    });

    window.scrollTo(0, 200);
}

// ==========================================
// BADGE DE CONFIANZA
// ==========================================

function addAIConfidenceBadge(bookInfo) {
    const existing = document.getElementById('aiBadge');
    if (existing) existing.remove();

    const styles = {
        alta:  { bg: '#d4edda', border: '#28a745', text: '#155724', label: '✅ Alta confianza' },
        media: { bg: '#fff3cd', border: '#ffc107', text: '#856404', label: '⚠️ Confianza media' },
        baja:  { bg: '#f8d7da', border: '#dc3545', text: '#721c24', label: '❓ Baja confianza' }
    };
    const s = styles[bookInfo.confianza] || styles.media;

    const badge = document.createElement('div');
    badge.id = 'aiBadge';
    badge.style.cssText = `background:${s.bg};border:1px solid ${s.border};color:${s.text};
        padding:10px 16px;border-radius:8px;margin-bottom:16px;font-size:13px;line-height:1.5;`;
    badge.innerHTML = `
        <strong>🤖 Identificado por Azure AI (GPT-4.1) — ${s.label}</strong>
        ${bookInfo.notaDeteccion ? `<br><span style="opacity:.85">${bookInfo.notaDeteccion}</span>` : ''}`;

    const bookCardSection = document.querySelector('.book-card-section');
    if (bookCardSection) bookCardSection.insertAdjacentElement('beforebegin', badge);
}

// ==========================================
// LOADING
// ==========================================

function showLoading() {
    document.getElementById('loadingText').textContent = '🤖 Azure AI está analizando la imagen...';
    document.getElementById('loadingOverlay').classList.remove('hidden');
    document.getElementById('analyzeBtn').disabled = true;
}

function hideLoading() {
    document.getElementById('loadingOverlay').classList.add('hidden');
    document.getElementById('analyzeBtn').disabled = false;
}

function showAIError(message) {
    const div = document.createElement('div');
    div.style.cssText = `position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);
        background:white;border-radius:12px;padding:28px 32px;
        box-shadow:0 20px 60px rgba(0,0,0,.3);max-width:440px;width:90%;
        text-align:center;z-index:9999;border-top:4px solid #0078d4;`;
    div.innerHTML = `
        <div style="font-size:48px;margin-bottom:12px">⚠️</div>
        <h3 style="color:#0078d4;margin:0 0 8px">Error del Agente Azure AI</h3>
        <p style="color:#555;font-size:14px;margin:0 0 20px;line-height:1.5;word-break:break-word">${message}</p>
        <button onclick="this.parentElement.remove()"
            style="background:#0078d4;color:white;border:none;padding:10px 24px;
                   border-radius:6px;cursor:pointer;font-size:14px;font-weight:600;">Cerrar</button>`;
    document.body.appendChild(div);
}

// ==========================================
// UTILIDADES
// ==========================================

function generateStars(rating) {
    const full = Math.floor(rating);
    const half = rating % 1 >= 0.5;
    const empty = 5 - full - (half ? 1 : 0);
    return `${'★'.repeat(full)}${half ? '☆' : ''}${'☆'.repeat(empty)} (${rating}/5)`;
}

function saveBook() {
    if (!currentBook) return;
    const id = currentBook.id || `ai_${currentBook.titulo.replace(/\s/g, '_')}`;
    if (savedBooks.find(b => (b.id || `ai_${b.titulo?.replace(/\s/g,'_')}`) === id)) {
        alert('Este libro ya está en Mis Libros'); return;
    }
    savedBooks.push({ ...currentBook, id });
    localStorage.setItem('savedBooks', JSON.stringify(savedBooks));
    alert('Libro guardado en Mis Libros ✓');
}

function loadSavedBooks() {
    try { savedBooks = JSON.parse(localStorage.getItem('savedBooks') || '[]'); } catch { savedBooks = []; }
}

function renderAllBooks() {
    const container = document.getElementById('allBooksGrid');
    container.innerHTML = '';
    if (allBooks.length === 0) {
        container.innerHTML = '<p style="color:#888;grid-column:1/-1;text-align:center;padding:40px">Sube una imagen para identificar libros con Azure AI.</p>';
        return;
    }
    allBooks.forEach(book => {
        const card = document.createElement('div');
        card.className = 'book-item';
        card.innerHTML = `
            <img src="img/${book.imagen}" alt="${book.titulo}" class="book-item-image" onerror="this.style.display='none'">
            <div class="book-item-info">
                <div class="book-item-title">${book.titulo}</div>
                <div class="book-item-author">${book.autor}</div>
                <div class="book-item-year">${book.anioEdicion}</div>
            </div>`;
        card.addEventListener('click', () => selectBookFromExplore(book));
        container.appendChild(card);
    });
}

function selectBookFromExplore(book) {
    currentBook = book;
    currentImageURL = null;
    ['explorar','mis-libros','upload-section'].forEach(id =>
        document.getElementById(id).classList.add('hidden'));
    document.getElementById('results-section').classList.remove('hidden');
    displayBookInfo(book);
    window.scrollTo(0, 0);
}

function displayBookInfo(book) {
    document.getElementById('bookTitulo').textContent = book.titulo;
    document.getElementById('bookAutor').textContent = book.autor;
    document.getElementById('bookAnio').textContent = book.anioEdicion;
    document.getElementById('bookGenero').textContent = book.genero;
    document.getElementById('bookValoracion').innerHTML = generateStars(book.valoracion);
    document.getElementById('bookSinopsis').textContent = book.sinopsis || '';
    const tl = document.getElementById('bookTemas');
    tl.innerHTML = '';
    (book.temasClaves || []).forEach(t => {
        const li = document.createElement('li'); li.textContent = t; tl.appendChild(li);
    });
    document.getElementById('bookEstructura').textContent = book.estructura || '';
    document.getElementById('bookTraducciones').textContent = book.traducciones ? `${book.traducciones}+ idiomas` : '';
    document.getElementById('bookImpacto').textContent = book.impacto || '';
    document.getElementById('bookCita').textContent = book.citaDestacada || '';
    document.getElementById('bookImage').src = currentImageURL || `img/${book.imagen}`;
    const badge = document.getElementById('aiBadge'); if (badge) badge.remove();
    displayRelatedBooks(book.librosRelacionados || []);
}

function displayRelatedBooks(ids) {
    const c = document.getElementById('relatedBooks'); c.innerHTML = '';
    ids.forEach(id => {
        const b = allBooks.find(x => x.id === id); if (!b) return;
        const card = document.createElement('div'); card.className = 'related-book-card';
        card.innerHTML = `<img src="img/${b.imagen}" alt="${b.titulo}"><div class="related-book-card-info"><div class="related-book-card-title">${b.titulo}</div><div class="related-book-card-author">${b.autor}</div></div>`;
        card.addEventListener('click', () => { currentBook = b; displayBookInfo(b); window.scrollTo(0,0); });
        c.appendChild(card);
    });
}

function renderSavedBooks() {
    const container = document.getElementById('savedBooksGrid');
    const empty = document.getElementById('noSavedBooks');
    if (savedBooks.length === 0) { container.innerHTML = ''; empty.classList.remove('hidden'); return; }
    empty.classList.add('hidden'); container.innerHTML = '';
    savedBooks.forEach(book => {
        const card = document.createElement('div'); card.className = 'book-item';
        card.innerHTML = `
            <div style="width:60px;height:80px;background:linear-gradient(135deg,#0078d4,#005a9e);
                        border-radius:4px;display:flex;align-items:center;justify-content:center;font-size:24px">📚</div>
            <div class="book-item-info">
                <div class="book-item-title">${book.titulo}</div>
                <div class="book-item-author">${book.autor||''}</div>
                <div class="book-item-year">${book.anioEdicion||''}</div>
            </div>`;
        card.addEventListener('click', () => {
            currentBook = book;
            book.esResultadoIA ? displayAIBookInfo(book) : selectBookFromExplore(book);
        });
        container.appendChild(card);
    });
}

function resetForm() {
    document.getElementById('fileInput').value = '';
    document.getElementById('upload-section').classList.remove('hidden');
    document.getElementById('results-section').classList.add('hidden');
    currentBook = null; currentImageURL = null; currentImageBase64 = null;
    const badge = document.getElementById('aiBadge'); if (badge) badge.remove();
    window.scrollTo(0, 0);
}

function navigateTo(target) {
    ['upload-section','results-section','explorar','mis-libros'].forEach(id =>
        document.getElementById(id).classList.add('hidden'));
    document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
    if (target === '#') {
        document.getElementById('upload-section').classList.remove('hidden');
        document.querySelector('a[href="#"]').classList.add('active');
    } else if (target === '#explorar') {
        document.getElementById('explorar').classList.remove('hidden');
        document.querySelector('a[href="#explorar"]').classList.add('active');
        renderAllBooks();
    } else if (target === '#mis-libros') {
        document.getElementById('mis-libros').classList.remove('hidden');
        document.querySelector('a[href="#mis-libros"]').classList.add('active');
        renderSavedBooks();
    }
    window.scrollTo(0, 0);
}

document.addEventListener('DOMContentLoaded', function () {
    const h = document.querySelector('a[href="#"]'); if (h) h.classList.add('active');
});
