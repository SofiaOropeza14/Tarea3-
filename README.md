# 📚 BookInfo — Agente Azure AI (GPT-4.1 con visión)

Aplicación web que usa **Azure AI Foundry con GPT-4.1** para identificar libros a partir de una fotografía de su portada.

---

## ✅ Configuración actual

| Parámetro | Valor |
|-----------|-------|
| Servicio | Azure AI Foundry |
| Modelo | GPT-4.1 (con visión) |
| Recurso | `libreria-resource` |
| API Version | `2025-01-01-preview` |

> La API Key y el endpoint ya están configurados en `js/app.js`. Solo necesitas abrir el proyecto con Live Server.

---

## 🚀 Cómo ejecutar en VS Code

1. Instala la extensión **Live Server** en VS Code
   (si ya la tienes, omite este paso)

2. Abre la carpeta del proyecto en VS Code:
   ```
   Archivo → Abrir carpeta → selecciona Tarea2_modified/
   ```

3. Haz clic derecho en `index.html` → **Open with Live Server**

4. La app abre en `http://127.0.0.1:5500`

> ⚠️ **No abras `index.html` directamente** con doble clic (protocolo `file://`).
> Los navegadores bloquean las peticiones a APIs externas desde `file://`.
> Siempre usa Live Server o cualquier servidor local.

---

## 🤖 Cómo funciona el agente

```
Usuario sube foto de portada
          ↓
  Clic en "🤖 Identificar Libro"
          ↓
  Imagen → Base64 en el navegador
          ↓
  POST a Azure AI Foundry
  (GPT-4.1, detail: high)
          ↓
  El modelo analiza:
  • Título y autor en la portada
  • Estilo editorial / época
  • Ilustración y tipografía
  • ISBN si es visible
          ↓
  Responde JSON estructurado
          ↓
  La app muestra:
  ✅ Título, autor, año, género
  ✅ Sinopsis completa
  ✅ Temas clave
  ✅ Estructura narrativa
  ✅ Impacto cultural
  ✅ Cita destacada
  ✅ Libros relacionados
  ✅ Nivel de confianza (Alta/Media/Baja)
```

---

## 📁 Estructura del proyecto

```
Tarea2_modified/
├── index.html                  # UI principal — botón "Identificar Libro"
├── css/
│   └── styles.css              # Estilos + loading overlay
├── js/
│   └── app.js                  # Agente Azure AI — endpoint y key configurados
├── data/
│   └── books.json              # Datos locales (sección Explorar)
├── img/                        # Portadas de ejemplo
└── Tarea2.code-workspace       # Abre esto en VS Code
```

---

## 🔧 Si necesitas cambiar la API Key

Abre `js/app.js` y modifica el bloque `AI_CONFIG`:

```javascript
const AI_CONFIG = {
    apiKey: "TU_NUEVA_KEY",
    deployment: "gpt-4.1",
    apiVersion: "2025-01-01-preview",
    endpoint: "https://libreria-resource.services.ai.azure.com/openai/deployments/gpt-4.1/chat/completions?api-version=2025-01-01-preview"
};
```

---

Desarrollado para el curso IA 103
