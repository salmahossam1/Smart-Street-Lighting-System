const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

// ================= CONFIGURATION =================

const CHANNEL_ID = 3601169;
const REFRESH_INTERVAL = 5000;
const OFFLINE_THRESHOLD = 60000;
const MAX_RESULTS = 100;
const OFF_DELAY_SEC = 10;

let timing = null;

const API_URL =
    `https://api.thingspeak.com/channels/${CHANNEL_ID}/feeds.json?results=${MAX_RESULTS}`;

let historicalData = [];
let energyChart;
let activityChart;
let latestReadingTime = null;
let requestInProgress = false;
let apiAvailable = false;


// ================= HELPER FUNCTIONS =================

function getElement(id) {
    return document.getElementById(id);
}

function formatDate(timestamp) {
    return new Date(timestamp).toLocaleString("en-GB");
}

function formatTime(timestamp) {
    return new Date(timestamp).toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
    });
}

function toNumber(value) {
    if (value === null || value === undefined || value === "") {
        return null;
    }

    const number = Number(value);

    return Number.isFinite(number) ? number : null;
}

function formatNumber(value, decimals = 2) {
    return value === null ? "--" : value.toFixed(decimals);
}


// ================= INITIALIZE CHARTS =================

function initializeCharts() {

    if (typeof Chart === "undefined") {
        console.warn("Chart.js could not be loaded.");
        return;
    }

    Chart.defaults.color = css("--muted");
    Chart.defaults.font.family = "Barlow, sans-serif";

    // Energy Saving Chart

    const energyContext = getElement("energyChart").getContext("2d");

    const gradient = energyContext.createLinearGradient(0, 0, 0, 300);

    gradient.addColorStop(0, css("--green") + "40");
    gradient.addColorStop(1, css("--green") + "03");

    energyChart = new Chart(energyContext, {
        type: "line",

        data: {
            labels: [],

            datasets: [{
                label: "Estimated Energy Saving (%)",
                data: [],
                borderColor: css("--green"),
                backgroundColor: gradient,
                borderWidth: 2,
                fill: true,
                tension: 0.3,
                pointRadius: 0,
                pointHoverRadius: 5,
                spanGaps: false
            }]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            interaction: {
                mode: "index",
                intersect: false
            },

            plugins: {
                legend: {
                    display: false
                },

                tooltip: {
                    callbacks: {
                        label: context =>
                            context.parsed.y === null ? "No data" : `Energy Saving: ${context.parsed.y.toFixed(2)}%`
                    }
                }
            },

            scales: {
                x: {
                    grid: {
                        display: false
                    },

                    ticks: {
                        maxTicksLimit: 6
                    }
                },

                y: {
                    min: 0,
                    max: 100,

                    grid: {
                        color: css("--grid")
                    },

                    ticks: {
                        callback: value => `${value}%`
                    }
                }
            }
        }
    });


    // Lighting Activity Chart

    activityChart = new Chart(
        getElement("activityChart"), {

        type: "line",

        data: {
            labels: [],

            datasets: [
                {
                    label: "Object detected",
                    data: [],
                    borderColor: css("--primary"),
                    backgroundColor: css("--primary"),
                    borderWidth: 2,
                    stepped: true,
                    pointRadius: 0
                },

                {
                    label: "Lights on",
                    data: [],
                    borderColor: css("--amber"),
                    backgroundColor: css("--amber"),
                    borderWidth: 2,
                    stepped: true,
                    pointRadius: 0
                }
            ]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            interaction: {
                mode: "index",
                intersect: false
            },

            plugins: {
                legend: {
                    position: "top",

                    labels: {
                        usePointStyle: true,
                        boxWidth: 8,
                        padding: 15
                    }
                }
            },

            scales: {
                x: {
                    grid: {
                        display: false
                    },

                    ticks: {
                        maxTicksLimit: 6
                    }
                },

                y: {
                    min: 0,
                    max: 1.1,

                    ticks: {
                        stepSize: 1,

                        callback: value => {
                            if (value === 0) return "OFF";
                            if (value === 1) return "ON";
                            return "";
                        }
                    },

                    grid: {
                        color: css("--grid")
                    }
                }
            }
        }
    });
}


// ================= CONNECTION STATUS =================

function updateConnectionStatus() {

    const status = getElement("connectionStatus");
    const text = getElement("connectionText");

    status.classList.remove("online", "offline");
    const notice = getElement("dataNotice");
    const fresh = apiAvailable && latestReadingTime && Date.now() - new Date(latestReadingTime).getTime() <= OFFLINE_THRESHOLD;
    notice.textContent = fresh ? "Recent cloud readings · Hardware connectivity is not independently verified." : !apiAvailable ? (historicalData.length ? "Cloud unavailable · Showing last received readings." : "Waiting for cloud data / connection unavailable. Retrying automatically.") : latestReadingTime ? "Historical snapshot · No reading received in the last 60 seconds." : "Channel contains no readings.";
    notice.classList.toggle("fresh", Boolean(fresh));

    if (!apiAvailable) {

        status.classList.add("offline");
        text.textContent = "Cloud unavailable";

        return;
    }

    if (!latestReadingTime) {

        text.textContent = "Waiting for Data";

        return;
    }

    const difference =
        Date.now() - new Date(latestReadingTime).getTime();

    if (difference <= OFFLINE_THRESHOLD) {

        status.classList.add("online");
        text.textContent = "Recent telemetry";

    } else {

        status.classList.add("offline");
        text.textContent = "Stale telemetry";
    }
}


// ================= UPDATE KPI CARDS =================

function updateDashboard(latest) {

    const motion = toNumber(latest.field1);
    const light = toNumber(latest.field2);
    const energy = toNumber(latest.field3);
    const operating = toNumber(latest.field4);


    // Object Detection

    const motionElement = getElement("motionStatus");

    motionElement.textContent =
        motion === 1 ? "Detected" :
        motion === 0 ? "No Object" : "--";

    motionElement.className =
        motion === 1 ? "text-green" : "text-muted";


    // Lighting Status

    const lightElement = getElement("lightStatus");

    lightElement.textContent =
        light === 1 ? "ON" :
        light === 0 ? "OFF" : "--";

    lightElement.className =
        light === 1 ? "text-yellow" : "text-muted";


    // Energy Saving

    getElement("energySaving").textContent =
        energy === null ? "--%" : `${energy.toFixed(2)}%`;

    getElement("energySaving").className = "text-green";


    // Operating Time

    getElement("operatingTime").textContent =
        `${formatNumber(operating)} min`;


    // Update Street Lights

    updateStreetLights(light);


    // Update Energy Gauge

    updateEnergyGauge(energy);


    // Last Recorded Reading

    latestReadingTime = latest.created_at;

    getElement("lastUpdated").textContent =
        formatDate(latest.created_at);

    computeTiming();
    renderTimer();
    updateConnectionStatus();
}


// ================= STREET LIGHT VISUALIZATION =================

function updateStreetLights(lightStatus) {

    const lamps = [
        getElement("lamp1"),
        getElement("lamp2"),
        getElement("lamp3")
    ];

    lamps.forEach(lamp => {

        lamp.classList.toggle("on", lightStatus === 1);

    });

    getElement("activeLights").textContent =
        lightStatus === 1 ? "3 / 3" :
        lightStatus === 0 ? "0 / 3" : "-- / 3";
}


// ================= ENERGY GAUGE =================

function updateEnergyGauge(value) {

    const gauge = getElement("energyGauge");

    const progress =
        value === null ? 0 :
        Math.min(100, Math.max(0, value));

    gauge.style.setProperty(
        "--progress",
        `${progress}%`
    );

    getElement("gaugeValue").textContent =
        value === null ? "--%" : `${value.toFixed(1)}%`;
}


// ================= UPDATE CHARTS =================

function updateCharts(feeds) {

    const labels = feeds.map(item =>
        formatTime(item.created_at)
    );

    const energyValues = feeds.map(item =>
        toNumber(item.field3)
    );

    const motionValues = feeds.map(item =>
        toNumber(item.field1)
    );

    const lightValues = feeds.map(item =>
        toNumber(item.field2)
    );


    if (energyChart) {

        energyChart.data.labels = labels;

        energyChart.data.datasets[0].data =
            energyValues;

        energyChart.update("none");
    }


    if (activityChart) {

        activityChart.data.labels = labels;

        activityChart.data.datasets[0].data =
            motionValues;

        activityChart.data.datasets[1].data =
            lightValues;

        activityChart.update("none");
    }
}


// ================= HISTORICAL DATA TABLE =================

function updateHistoryTable(feeds) {

    const table = getElement("historyTable");

    table.innerHTML = "";

    const recentData = [...feeds]
        .reverse()
        .slice(0, 20);

    recentData.forEach(item => {

        const motion = toNumber(item.field1);
        const light = toNumber(item.field2);
        const energy = toNumber(item.field3);
        const operating = toNumber(item.field4);

        const row = document.createElement("tr");

        row.innerHTML = `

            <td>
                ${formatDate(item.created_at)}
            </td>

            <td>
                <span class="status-badge ${motion === 1 ? "on" : "off"}">
                    ${motion === 1 ? "Detected" :
                      motion === 0 ? "No Object" : "--"}
                </span>
            </td>

            <td>
                <span class="status-badge ${light === 1 ? "on" : "off"}">
                    ${light === 1 ? "ON" :
                      light === 0 ? "OFF" : "--"}
                </span>
            </td>

            <td>
                ${formatNumber(energy)}%
            </td>

            <td>
                ${formatNumber(operating)} min
            </td>
        `;

        table.appendChild(row);
    });
}


// ================= FETCH THINGSPEAK DATA =================

async function fetchData() {

    if (requestInProgress) return;

    requestInProgress = true;

    const controller = new AbortController();

    const timeout = setTimeout(() => {
        controller.abort();
    }, 10000);

    try {

        const response = await fetch(API_URL, {
            cache: "no-store",
            signal: controller.signal
        });

        if (!response.ok) {
            throw new Error(`HTTP Error: ${response.status}`);
        }

        const data = await response.json();

        if (!data || !Array.isArray(data.feeds)) {
            throw new Error("Invalid ThingSpeak response");
        }

        apiAvailable = true;

        data.feeds = data.feeds.filter(row => Number.isFinite(Date.parse(row.created_at))).sort((a,b) => Date.parse(a.created_at)-Date.parse(b.created_at));
        if (data.feeds.length === 0) {
            historicalData = []; timing = null;
            ["motionStatus","lightStatus","energySaving","operatingTime","lastUpdated","aEvents","aSessions","aDuty","aTail","aLongest","aPeak"].forEach(id => getElement(id).textContent = "—");
            updateStreetLights(null); updateEnergyGauge(null); updateCharts([]);
            if(hourChart){hourChart.data.datasets[0].data=Array(24).fill(null);hourChart.update("none");}
            getElement("historyTable").innerHTML = '<tr><td colspan="5">No readings available.</td></tr>';
            getElement("insightText").textContent = "No readings available for analysis.";

            latestReadingTime = null;

            updateConnectionStatus();

            return;
        }

        historicalData = data.feeds;

        const latest =
            historicalData[historicalData.length - 1];

        updateDashboard(latest);

        updateCharts(historicalData);

        updateHistoryTable(historicalData);

        analyzeData(historicalData);

        console.log("Smart Street Lighting data updated successfully!");

    } catch (error) {

        apiAvailable = false;

        console.error(
            "ThingSpeak connection error:",
            error
        );

        updateConnectionStatus();

    } finally {

        clearTimeout(timeout);

        requestInProgress = false;
    }
}


// ================= EXPORT CSV =================

function downloadCSV() {

    if (historicalData.length === 0) {

        alert("No data available to download.");

        return;
    }

    const headers = [
        "Timestamp_UTC",
        "Entry_ID",
        "Object_Status",
        "Light_Status",
        "Estimated_Energy_Saving_Percent",
        "Operating_Time_Minutes"
    ];

    const rows = historicalData.map(item => [

        item.created_at,
        item.entry_id,
        item.field1 ?? "",
        item.field2 ?? "",
        item.field3 ?? "",
        item.field4 ?? ""

    ]);

    const csvContent = [
        headers.join(","),
        ...rows.map(row => row.join(","))
    ].join("\n");

    const blob = new Blob(
        [csvContent],
        { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;

    link.download =
        `Smart Street Lighting_Data_${new Date().toISOString().slice(0, 10)}.csv`;

    document.body.appendChild(link);

    link.click();

    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
}


// ================= SIDEBAR NAVIGATION =================

function initializeNavigation() {

    const links =
        document.querySelectorAll(".sidebar nav a");

    links.forEach(link => {

        link.addEventListener("click", () => {

            links.forEach(item =>
                item.classList.remove("active")
            );

            link.classList.add("active");

        });
    });
}


// ================= START APPLICATION =================

document.addEventListener("DOMContentLoaded", () => {

    // Load Lucide Icons

    if (window.lucide) {
        lucide.createIcons();
    }

    // Initialize Dashboard

    initializeCharts();

    initHourChart();

    initializeNavigation();

    // CSV Export Button

    getElement("downloadCSV").addEventListener("click", downloadCSV);
    getElement("refreshNow").addEventListener("click", fetchData);

    // Fetch Initial Data

    fetchData();

    // Automatic Data Refresh

    setInterval(fetchData, REFRESH_INTERVAL);

    // Monitor Data Freshness

    setInterval(updateConnectionStatus, 1000);

    // Live countdown

    setInterval(renderTimer, 250);

    console.log("Smart Street Lighting Dashboard Initialized!");

});

// ================= LIGHT TIMER (ESTIMATED) =================
// The ESP32 uploads every ~16 s, so the countdown is estimated
// from the latest reading time and the fixed 10 s shutdown delay.

function computeTiming() {

    const latest = historicalData[historicalData.length - 1];

    if (!latest) { timing = null; return; }

    const light = toNumber(latest.field2);
    const motion = toNumber(latest.field1);
    const readingAt = new Date(latest.created_at).getTime();

    let litSince = null;
    let partial = false;

    if (light === 1) {

        let i = historicalData.length - 1;

        while (i >= 0 && toNumber(historicalData[i].field2) === 1) i--;

        partial = i < 0;
        litSince = new Date(historicalData[i + 1].created_at).getTime();
    }

    timing = { light, motion, readingAt, litSince, partial };
}

function formatDuration(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const m = Math.floor(total / 60);
    const s = String(total % 60).padStart(2, "0");
    return `${m}:${s}`;
}

function renderTimer() {

    const box = getElement("timerBox");

    if (!timing || !apiAvailable || Date.now() - timing.readingAt > OFFLINE_THRESHOLD || timing.light === null) {
        box.dataset.state = "idle";
        getElement("timerValue").textContent = "--";
        getElement("timerUnit").textContent = "";
        getElement("timerLabel").textContent = "Waiting for data";
        getElement("timerHint").textContent = "A recent valid reading is required for an estimate.";
        getElement("timerRing").style.setProperty("--progress", "0%");
        getElement("litFor").textContent = "--";
        return;
    }

    const { light, motion, readingAt, litSince, partial } = timing;
    const elapsed = (Date.now() - readingAt) / 1000;
    const remaining = Math.max(0, OFF_DELAY_SEC - elapsed);

    let state = "idle";
    let value = "OFF", unit = "", label = "Lights off",
        hint = "Standby. The lights switch on when an object is detected.",
        progress = 0, litMs = null;

    if (light === 1 && motion === 1) {

        state = "holding";
        value = "HOLD"; label = "Object detected";
        hint = "The shutdown timer stays reset while the object is in range.";
        progress = 100;
        litMs = Math.max(0, readingAt - litSince);

    } else if (light === 1 && motion === 0 && remaining > 0) {

        state = "counting";
        value = Math.ceil(remaining); unit = "sec";
        label = "Turning off in about " + Math.ceil(remaining) + " s";
        hint = "No object in range. Estimated from the last cloud update.";
        progress = (remaining / OFF_DELAY_SEC) * 100;
        litMs = Math.max(0, readingAt - litSince);

    } else if (light === 1) {

        state = "waiting";
        value = "—"; unit = "";
        label = "Awaiting confirmation";
        hint = "Waiting for the next cloud update to confirm (about every 16 s).";
        litMs = Math.max(0, readingAt - litSince);
    }

    box.dataset.state = state;
    getElement("timerRing").style.setProperty("--progress", progress + "%");
    getElement("timerValue").textContent = value;
    getElement("timerUnit").textContent = unit;
    getElement("timerLabel").textContent = label;
    getElement("timerHint").textContent = hint;
    getElement("litFor").textContent =
        litMs === null ? "--" : (partial ? "\u2265 " : "") + formatDuration(litMs);

    
}


// ================= ANALYSIS (from the retrieved readings) =================

let hourChart;

function initHourChart() {

    if (typeof Chart === "undefined") return;

    hourChart = new Chart(getElement("hourChart"), {
        type: "bar",
        data: {
            labels: Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0")),
            datasets: [{ label: "Detections", data: Array(24).fill(0), backgroundColor: css("--primary"), borderRadius: 3 }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: { grid: { display: false }, ticks: { maxTicksLimit: 12 } },
                y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: css("--grid") } }
            }
        }
    });
}

function analyzeData(feeds) {

    const n = feeds.length;
    if (n === 0) return;

    const hours = Array(24).fill(0);
    let events = 0, sessions = 0, lit = 0, tail = 0, longest = 0;
    let prevM = 0, prevL = 0, streakStart = 0;

    feeds.forEach(item => {

        const m = toNumber(item.field1);
        const l = toNumber(item.field2);
        const t = new Date(item.created_at).getTime();

        if (m === 1 && prevM !== 1) events++;
        if (m === 1) hours[new Date(t).getHours()]++;

        if (l === 1) {
            if (prevL !== 1) { sessions++; streakStart = t; }
            lit++;
            if (m === 0) tail++;
            longest = Math.max(longest, t - streakStart);
        }

        prevM = m;
        prevL = l;
    });

    const spanMs = new Date(feeds[n - 1].created_at) - new Date(feeds[0].created_at);
    const spanMin = Math.max(1, Math.round(spanMs / 60000));
    const duty = (lit / n) * 100;
    const peak = Math.max(...hours);
    const peakHour = hours.indexOf(peak);
    const pad = h => String(h).padStart(2, "0");

    getElement("aEvents").textContent = events;
    getElement("aSessions").textContent = sessions;
    getElement("aDuty").textContent = `${duty.toFixed(0)}%`;
    getElement("aTail").textContent = lit ? `${((tail / lit) * 100).toFixed(0)}%` : "--";
    getElement("aLongest").textContent = lit ? formatDuration(longest) : "--";
    getElement("aPeak").textContent = peak ? `${pad(peakHour)}:00` : "--";

    getElement("insightText").textContent =
        `Across the last ${n} readings (${spanMin} min), the lights were on in ${duty.toFixed(0)}% of them. ` +
        `${events} observed detection runs and ${sessions} lighting runs were recorded; ${(100 - duty).toFixed(0)}% of readings ` +
        `had the lights off that an always-on lamp would have kept lit. Counts come from recorded readings only.`;

    if (hourChart) {
        hourChart.data.datasets[0].data = hours;
        hourChart.update("none");
    }
}


// ================= THEME TOGGLE =================

document.addEventListener("DOMContentLoaded", () => {

    getElement("themeToggle").addEventListener("click", () => {

        const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";

        try { localStorage.setItem("theme", next); } catch (e) {}

        location.reload();
    });
});
