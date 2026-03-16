/**
 * AED Exchange Dashboard - Main Application Logic
 */

// Configuration
const CONFIG = {
    endpoints: {
        current: 'https://deshawn-wary-geekily.ngrok-free.dev/webhook/AED_Current',
        history: 'https://deshawn-wary-geekily.ngrok-free.dev/webhook/AED_DATA',
        prediction: 'https://deshawn-wary-geekily.ngrok-free.dev/webhook/AED_Prediction'
    },
    pollIntervals: {
        current: 30000, // 30 seconds
        history: 120000, // 2 minutes
        prediction: 300000 // 5 minutes
    },
    colors: {
        primary: '#3b82f6',
        secondary: '#06b6d4',
        accent: '#0ea5e9',
        text: '#e2e8f0',
        textMuted: '#64748b',
        grid: 'rgba(255, 255, 255, 0.05)'
    }
};

// Global State
let chartInstance = null;
let currentRateValue = null;
let isLightMode = localStorage.getItem('theme') === 'light';

// DOM Elements
const elements = {
    themeToggle: document.getElementById('themeToggle'),
    currentRate: document.getElementById('currentRateValue'),
    lastUpdatedCurrent: document.getElementById('lastUpdatedCurrent'),
    currentRateWrapper: document.getElementById('currentRateWrapper'),
    predictionValue: document.getElementById('predictionValue'),
    predictionDate: document.getElementById('predictionDate'),
    chartCanvas: document.getElementById('aedHistoryChart'),
    lastUpdatedGraph: document.getElementById('lastUpdatedGraph')
};

/**
 * Initialization and Event Setup
 */
document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    initScrollAnimations();
    setupSmoothScrolling();
    
    // Initial data fetch
    fetchCurrentRate();
    fetchHistoryData();
    fetchPredictionData();
    
    // Set up polling
    setInterval(fetchCurrentRate, CONFIG.pollIntervals.current);
    setInterval(fetchHistoryData, CONFIG.pollIntervals.history);
    setInterval(fetchPredictionData, CONFIG.pollIntervals.prediction);
    
    // Event Listeners
    elements.themeToggle.addEventListener('click', toggleTheme);
});

/**
 * Theme Management
 */
function initTheme() {
    if (isLightMode) {
        document.body.classList.add('light-mode');
        elements.themeToggle.innerHTML = '<i class="fa-solid fa-moon"></i>';
    } else {
        elements.themeToggle.innerHTML = '<i class="fa-solid fa-sun"></i>';
    }
}

function toggleTheme() {
    isLightMode = !isLightMode;
    if (isLightMode) {
        document.body.classList.add('light-mode');
        elements.themeToggle.innerHTML = '<i class="fa-solid fa-moon"></i>';
        localStorage.setItem('theme', 'light');
    } else {
        document.body.classList.remove('light-mode');
        elements.themeToggle.innerHTML = '<i class="fa-solid fa-sun"></i>';
        localStorage.setItem('theme', 'dark');
    }
    
    // Refresh chart to pick up new CSS variables
    if (chartInstance) {
        chartInstance.destroy();
        chartInstance = null;
        fetchHistoryData(); // Re-fetch or re-render using existing data is better, but this works given polling
    }
}

/**
 * API Fetching Functions
 */

// Helper fetch with ngrok headers
async function fetchWithNgrok(url) {
    return fetch(url, {
        headers: {
            'ngrok-skip-browser-warning': 'true',
            'Accept': 'application/json'
        }
    });
}

// Format timestamp
function formatTime(date = new Date()) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

// Animate numbers counting up
function animateValue(element, start, end, duration) {
    let startTimestamp = null;
    const step = (timestamp) => {
        if (!startTimestamp) startTimestamp = timestamp;
        const progress = Math.min((timestamp - startTimestamp) / duration, 1);
        // Easing (easeOutCubic)
        const easeOut = 1 - Math.pow(1 - progress, 3);
        const currentVal = start + easeOut * (end - start);
        element.textContent = currentVal.toFixed(4);
        if (progress < 1) {
            window.requestAnimationFrame(step);
        } else {
            element.textContent = end.toFixed(4);
        }
    };
    window.requestAnimationFrame(step);
}

async function fetchCurrentRate() {
    try {
        const response = await fetchWithNgrok(CONFIG.endpoints.current);
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        const data = await response.json();
        
        // Extract rate based on likely webhook structures
        let newRate;
        if (Array.isArray(data) && data.length > 0) {
            newRate = data[0].AED || data[0].rate || data[0].value;
        } else if (data && typeof data === 'object') {
            newRate = data.rate || data.value || data.AED_Current || data.AED || Object.values(data)[0];
        } else {
            newRate = data;
        }
        
        let newRateFloat = parseFloat(newRate);
        
        if (isNaN(newRateFloat)) throw new Error("Invalid rate format received");

        // Animate if changed
        if (currentRateValue !== newRateFloat) {
            if (currentRateValue !== null) {
                elements.currentRate.classList.add('updated');
                animateValue(elements.currentRate, currentRateValue, newRateFloat, 1000);
                setTimeout(() => {
                    elements.currentRate.classList.remove('updated');
                }, 500);
            } else {
                // Initial load animation from 0
                animateValue(elements.currentRate, 0, newRateFloat, 1500);
            }
        }
        
        currentRateValue = newRateFloat;
        elements.lastUpdatedCurrent.textContent = `Last updated: ${formatTime()}`;
        
    } catch (error) {
        console.error('Error fetching current rate:', error);
        elements.lastUpdatedCurrent.textContent = 'Awaiting live data...';
    }
}

async function fetchPredictionData() {
    try {
        const response = await fetchWithNgrok(CONFIG.endpoints.prediction);
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        const data = await response.json();
        
        // Extract prediction data based on likely structures
        let rate, targetDate;
        
        if (Array.isArray(data) && data.length > 0) {
            rate = data[0].AED || data[0].prediction || data[0].rate;
            targetDate = data[0].DATE || data[0].date || data[0].target;
        } else if (data && typeof data === 'object') {
            rate = data.prediction || data.rate || data.value || data.AED_Prediction || data.AED;
            targetDate = data.date || data.target || data.forecast_date || data.DATE;
        }
        
        if (!rate) throw new Error("Could not parse prediction rate");
        
        elements.predictionValue.textContent = parseFloat(rate).toFixed(4);
        
        if (targetDate) {
            elements.predictionDate.textContent = `Target: ${targetDate}`;
        } else {
            const tmr = new Date();
            tmr.setDate(tmr.getDate() + 1);
            elements.predictionDate.textContent = `Forecasted for ${tmr.toLocaleDateString()}`;
        }
        
        // Optional pulse effect when loaded
        elements.predictionValue.classList.add('updated');
        setTimeout(() => elements.predictionValue.classList.remove('updated'), 1000);
        
    } catch (error) {
        console.error('Error fetching prediction:', error);
        elements.predictionDate.textContent = 'Awaiting prediction data...';
    }
}

async function fetchHistoryData() {
    try {
        const response = await fetchWithNgrok(CONFIG.endpoints.history);
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        const data = await response.json();
        
        // Process data for Chart.js
        let labels = [];
        let values = [];
        
        // Handle various JSON structures
        if (Array.isArray(data)) {
            labels = data.map(item => item.DATE || item.date || item.timestamp || item.x);
            values = data.map(item => item.AED || item.rate || item.value || item.y);
        } else if (data && typeof data === 'object') {
            if (data.history || data.data) {
                const arr = data.history || data.data;
                if (Array.isArray(arr)) {
                    labels = arr.map(item => item.DATE || item.date || item.timestamp);
                    values = arr.map(item => item.AED || item.rate || item.value);
                }
            } else {
                labels = Object.keys(data);
                values = Object.values(data);
            }
        }
        
        if (!labels.length || !values.length) {
            throw new Error('Data format unhandled or empty array');
        }
        
        // Strictly restrict to latest 5 rates
        const limitedLabels = labels.slice(-5);
        const limitedValues = values.slice(-5);
        
        renderOrUpdateChart(limitedLabels, limitedValues);
        elements.lastUpdatedGraph.textContent = `Last synced: ${formatTime()}`;
        
    } catch (error) {
        console.error('Error fetching history:', error);
        elements.lastUpdatedGraph.textContent = `Awaiting historical data...`;
    }
}

/**
 * Chart Configuration and Rendering
 */
function renderOrUpdateChart(labels, data) {
    if (chartInstance) {
        // Update existing chart
        chartInstance.data.labels = labels;
        chartInstance.data.datasets[0].data = data;
        chartInstance.update({
            duration: 800,
            easing: 'easeOutQuart'
        });
        return;
    }

    // Dynamic graph colors based on theme
    const rootStyles = getComputedStyle(document.body);
    const primaryColor = rootStyles.getPropertyValue('--accent-blue').trim() || CONFIG.colors.primary;
    const secondaryColor = rootStyles.getPropertyValue('--accent-cyan').trim() || CONFIG.colors.secondary;
    const textColor = rootStyles.getPropertyValue('--text-muted').trim() || CONFIG.colors.textMuted;
    const gridColor = isLightMode ? 'rgba(0, 0, 0, 0.05)' : 'rgba(255, 255, 255, 0.05)';

    // Gradient generation setup
    const ctx = elements.chartCanvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, 0, 400);
    gradient.addColorStop(0, isLightMode ? 'rgba(59, 130, 246, 0.2)' : 'rgba(59, 130, 246, 0.4)'); 
    gradient.addColorStop(1, 'rgba(6, 182, 212, 0.0)');  
    
    // Create new chart
    Chart.defaults.color = textColor;
    Chart.defaults.font.family = "'Outfit', sans-serif";
    
    chartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'USD / AED Rate',
                data: data,
                borderColor: primaryColor,
                borderWidth: 3,
                backgroundColor: gradient,
                fill: true,
                pointBackgroundColor: secondaryColor,
                pointBorderColor: isLightMode ? '#0f172a' : '#fff',
                pointBorderWidth: 2,
                pointRadius: 6,
                pointHoverRadius: 8,
                tension: 0.4 // Smooth curves
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: 'index',
                intersect: false,
            },
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    backgroundColor: 'rgba(10, 15, 26, 0.9)',
                    titleColor: CONFIG.colors.text,
                    bodyColor: CONFIG.colors.accent,
                    borderColor: 'rgba(255, 255, 255, 0.1)',
                    borderWidth: 1,
                    padding: 12,
                    displayColors: false,
                    callbacks: {
                        label: function(context) {
                            return ` Rate: ${context.parsed.y.toFixed(4)}`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    grid: {
                        display: false,
                        drawBorder: false
                    },
                    ticks: {
                        maxTicksLimit: 5 // Ensure only up to 5 ticks show
                    }
                },
                y: {
                    grid: {
                        color: gridColor,
                        drawBorder: false
                    },
                    grace: '5%' 
                }
            },
            animation: {
                duration: 1500,
                easing: 'easeOutQuart'
            }
        }
    });
}

/**
 * UI Interactions
 */

// Intersection Observer for scroll animations
function initScrollAnimations() {
    const fadeElements = document.querySelectorAll('.fade-in');
    
    const observerOptions = {
        root: null, // viewport
        rootMargin: '0px 0px -50px 0px', // Trigger slightly before it comes into view
        threshold: 0.1 
    };
    
    const observer = new IntersectionObserver((entries, observer) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('visible');
            }
        });
    }, observerOptions);
    
    fadeElements.forEach(el => observer.observe(el));
}

// Smooth scrolling for navigation links
function setupSmoothScrolling() {
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function(e) {
            e.preventDefault();
            
            const targetId = this.getAttribute('href');
            if (targetId === '#') return;
            
            const targetElement = document.querySelector(targetId);
            if (targetElement) {
                // Adjust for fixed header
                const headerOffset = 80;
                const elementPosition = targetElement.getBoundingClientRect().top;
                const offsetPosition = elementPosition + window.pageYOffset - headerOffset;
                
                window.scrollTo({
                    top: offsetPosition,
                    behavior: 'smooth'
                });
            }
        });
    });
}
