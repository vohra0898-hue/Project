const dashboardRoot = document.getElementById("dashboardApp");
const industryCount = Number(dashboardRoot?.dataset.industryCount || "0");
const apiUrl = dashboardRoot?.dataset.apiUrl || "/api/";

const industryOne = document.getElementById("industryOne");
const industryTwo = document.getElementById("industryTwo");
const compareBtn = document.getElementById("compareBtn");
const swapBtn = document.getElementById("swapBtn");
const statusMessage = document.getElementById("statusMessage");
const differenceSummary = document.getElementById("differenceSummary");
const downloadComparisonBtn = document.getElementById("downloadComparisonBtn");
const downloadDifferenceBtn = document.getElementById("downloadDifferenceBtn");
const comparisonCanvas = document.getElementById("comparisonChart");
const differenceCanvas = document.getElementById("differenceChart");

const chartBackground = "#fffaf2";
const comparisonColors = [
    { stroke: "#b86a3c", fill: "rgba(184, 106, 60, 0.18)" },
    { stroke: "#6d8b74", fill: "rgba(109, 139, 116, 0.18)" },
];

let comparisonChartData = null;
let differenceChartData = null;
let resizeTimer;

function setDefaultSelections() {
    if (industryOne.options.length > 0) {
        industryOne.selectedIndex = 0;
    }

    if (industryTwo.options.length > 1) {
        industryTwo.selectedIndex = 1;
    } else if (industryTwo.options.length > 0) {
        industryTwo.selectedIndex = 0;
    }
}

function setStatus(message, isError = false) {
    statusMessage.textContent = message;
    statusMessage.classList.toggle("error", isError);
}

function calculateDifference(firstSeries, secondSeries) {
    return firstSeries.data.map((value, index) => {
        const otherValue = secondSeries.data[index];
        if (value === null || otherValue === null) {
            return null;
        }

        return Number((value - otherValue).toFixed(2));
    });
}

function formatValue(value) {
    return new Intl.NumberFormat("en-CA", {
        maximumFractionDigits: 0,
    }).format(value);
}

function updateSummary(years, firstSeries, secondSeries, differences) {
    const validDiffs = differences
        .map((value, index) => ({ value, year: years[index] }))
        .filter(item => item.value !== null);

    if (!validDiffs.length) {
        differenceSummary.textContent = "No valid difference values are available for the selected industries.";
        return;
    }

    const largestGap = validDiffs.reduce((current, item) => {
        if (!current || Math.abs(item.value) > Math.abs(current.value)) {
            return item;
        }

        return current;
    }, null);

    const direction = largestGap.value >= 0 ? "above" : "below";
    differenceSummary.textContent = `${firstSeries.label} is farthest ${direction} ${secondSeries.label} in ${largestGap.year}, with a gap of ${formatValue(Math.abs(largestGap.value))}.`;
}

function getCanvasMetrics(canvas) {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(Math.round(rect.width), 320);
    const height = Math.max(Math.round(rect.height), 220);
    const pixelRatio = window.devicePixelRatio || 1;

    canvas.width = width * pixelRatio;
    canvas.height = height * pixelRatio;

    const context = canvas.getContext("2d");
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.clearRect(0, 0, width, height);

    return { context, width, height };
}

function getSeriesRange(seriesGroups) {
    const values = seriesGroups
        .flatMap(group => group.values)
        .filter(value => value !== null && Number.isFinite(value));

    if (!values.length) {
        return { min: 0, max: 1 };
    }

    let min = Math.min(...values);
    let max = Math.max(...values);

    if (min === max) {
        const padding = Math.max(Math.abs(min) * 0.1, 1);
        min -= padding;
        max += padding;
    } else {
        const padding = (max - min) * 0.12;
        min -= padding;
        max += padding;
    }

    return { min, max };
}

function getDifferenceRange(values) {
    const filtered = values.filter(value => value !== null && Number.isFinite(value));
    if (!filtered.length) {
        return { min: -1, max: 1 };
    }

    let min = Math.min(...filtered, 0);
    let max = Math.max(...filtered, 0);

    if (min === max) {
        const padding = Math.max(Math.abs(max) * 0.25, 1);
        min -= padding;
        max += padding;
    } else {
        const padding = (max - min) * 0.12;
        min -= padding;
        max += padding;
    }

    return { min, max };
}

function getLineY(value, bounds, chartArea) {
    const ratio = (value - bounds.min) / (bounds.max - bounds.min);
    return chartArea.bottom - ratio * chartArea.height;
}

function drawAxes(context, chartArea, tickValues, formatter, xLabels) {
    context.save();
    context.strokeStyle = "#444444";
    context.fillStyle = "#444444";
    context.lineWidth = 1;
    context.font = "12px Arial";

    context.beginPath();
    context.moveTo(chartArea.left, chartArea.top);
    context.lineTo(chartArea.left, chartArea.bottom);
    context.lineTo(chartArea.right, chartArea.bottom);
    context.stroke();

    tickValues.forEach(value => {
        const y = getLineY(value.value, value.bounds, chartArea);
        context.strokeStyle = "#d8d8d8";
        context.beginPath();
        context.moveTo(chartArea.left, y);
        context.lineTo(chartArea.right, y);
        context.stroke();

        context.fillStyle = "#444444";
        context.textAlign = "right";
        context.textBaseline = "middle";
        context.fillText(formatter(value.value), chartArea.left - 10, y);
    });

    if (xLabels.length === 1) {
        context.textAlign = "center";
        context.textBaseline = "top";
        context.fillText(String(xLabels[0]), chartArea.left + chartArea.width / 2, chartArea.bottom + 10);
    } else {
        const step = chartArea.width / (xLabels.length - 1);
        xLabels.forEach((label, index) => {
            const x = chartArea.left + step * index;
            context.strokeStyle = "#b0b0b0";
            context.beginPath();
            context.moveTo(x, chartArea.bottom);
            context.lineTo(x, chartArea.bottom + 5);
            context.stroke();

            context.fillStyle = "#444444";
            context.textAlign = index === 0 ? "left" : index === xLabels.length - 1 ? "right" : "center";
            context.textBaseline = "top";
            context.fillText(String(label), x, chartArea.bottom + 10);
        });
    }

    context.restore();
}

function buildTickSet(bounds, steps = 5) {
    const ticks = [];
    for (let index = 0; index <= steps; index += 1) {
        const value = bounds.min + ((bounds.max - bounds.min) / steps) * index;
        ticks.push({ value, bounds });
    }

    return ticks;
}

function drawLegend(context, chartArea, series) {
    const startX = chartArea.left;
    let cursorX = startX;
    const y = chartArea.top - 28;

    context.save();
    context.font = "12px Arial";
    context.textBaseline = "middle";

    series.forEach(item => {
        context.fillStyle = item.color.stroke;
        context.beginPath();
        context.arc(cursorX + 6, y, 5, 0, Math.PI * 2);
        context.fill();

        context.fillStyle = "#333333";
        context.textAlign = "left";
        context.fillText(item.label, cursorX + 18, y);
        cursorX += context.measureText(item.label).width + 42;
    });

    context.restore();
}

function drawLineChart(canvas, chartData) {
    const { context, width, height } = getCanvasMetrics(canvas);
    const padding = { top: 48, right: 24, bottom: 54, left: 78 };
    const chartArea = {
        left: padding.left,
        top: padding.top,
        right: width - padding.right,
        bottom: height - padding.bottom,
    };
    chartArea.width = chartArea.right - chartArea.left;
    chartArea.height = chartArea.bottom - chartArea.top;

    const bounds = getSeriesRange(chartData.series.map(item => ({ values: item.data })));
    const tickValues = buildTickSet(bounds);

    context.fillStyle = chartBackground;
    context.fillRect(0, 0, width, height);
    drawAxes(context, chartArea, tickValues, formatValue, chartData.years);
    drawLegend(context, chartArea, chartData.series);

    const step = chartData.years.length > 1 ? chartArea.width / (chartData.years.length - 1) : 0;

    chartData.series.forEach(item => {
        context.save();
        context.strokeStyle = item.color.stroke;
        context.fillStyle = item.color.fill;
        context.lineWidth = 3;
        context.lineJoin = "round";
        context.lineCap = "round";

        let started = false;
        context.beginPath();

        item.data.forEach((value, index) => {
            if (value === null || !Number.isFinite(value)) {
                started = false;
                return;
            }

            const x = chartArea.left + step * index;
            const y = getLineY(value, bounds, chartArea);

            if (!started) {
                context.moveTo(x, y);
                started = true;
            } else {
                context.lineTo(x, y);
            }
        });

        context.stroke();

        item.data.forEach((value, index) => {
            if (value === null || !Number.isFinite(value)) {
                return;
            }

            const x = chartArea.left + step * index;
            const y = getLineY(value, bounds, chartArea);

            context.fillStyle = item.color.stroke;
            context.beginPath();
            context.arc(x, y, 4, 0, Math.PI * 2);
            context.fill();

            context.fillStyle = "#ffffff";
            context.beginPath();
            context.arc(x, y, 1.5, 0, Math.PI * 2);
            context.fill();
        });

        context.restore();
    });
}

function drawBarChart(canvas, chartData) {
    const { context, width, height } = getCanvasMetrics(canvas);
    const padding = { top: 24, right: 24, bottom: 54, left: 78 };
    const chartArea = {
        left: padding.left,
        top: padding.top,
        right: width - padding.right,
        bottom: height - padding.bottom,
    };
    chartArea.width = chartArea.right - chartArea.left;
    chartArea.height = chartArea.bottom - chartArea.top;

    const bounds = getDifferenceRange(chartData.values);
    const tickValues = buildTickSet(bounds);
    const zeroY = getLineY(0, bounds, chartArea);

    context.fillStyle = chartBackground;
    context.fillRect(0, 0, width, height);
    drawAxes(context, chartArea, tickValues, formatValue, chartData.years);

    const slotWidth = chartData.years.length ? chartArea.width / chartData.years.length : chartArea.width;
    const barWidth = Math.max(Math.min(slotWidth * 0.68, 36), 10);

    chartData.values.forEach((value, index) => {
        if (value === null || !Number.isFinite(value)) {
            return;
        }

        const centerX = chartArea.left + slotWidth * index + slotWidth / 2;
        const x = centerX - barWidth / 2;
        const y = getLineY(value, bounds, chartArea);
        const top = Math.min(y, zeroY);
        const barHeight = Math.max(Math.abs(zeroY - y), 1);

        context.fillStyle = value >= 0 ? "rgba(184, 106, 60, 0.8)" : "rgba(109, 139, 116, 0.8)";
        context.beginPath();
        context.roundRect(x, top, barWidth, barHeight, 6);
        context.fill();
    });

    context.save();
    context.strokeStyle = "#666666";
    context.lineWidth = 1.2;
    context.beginPath();
    context.moveTo(chartArea.left, zeroY);
    context.lineTo(chartArea.right, zeroY);
    context.stroke();
    context.restore();
}

function renderCharts(data) {
    const [firstSeries, secondSeries] = data.series;
    const years = data.years;
    const differences = calculateDifference(firstSeries, secondSeries);

    comparisonChartData = {
        years,
        series: [
            { ...firstSeries, color: comparisonColors[0] },
            { ...secondSeries, color: comparisonColors[1] },
        ],
    };

    differenceChartData = {
        years,
        values: differences,
    };

    drawLineChart(comparisonCanvas, comparisonChartData);
    drawBarChart(differenceCanvas, differenceChartData);

    updateSummary(years, firstSeries, secondSeries, differences);
    downloadComparisonBtn.disabled = false;
    downloadDifferenceBtn.disabled = false;
    setStatus(`Showing ${firstSeries.label} and ${secondSeries.label} across ${years.length} years.`);
}

function redrawCharts() {
    if (comparisonChartData) {
        drawLineChart(comparisonCanvas, comparisonChartData);
    }

    if (differenceChartData) {
        drawBarChart(differenceCanvas, differenceChartData);
    }
}

async function loadComparison() {
    const firstValue = industryOne.value;
    const secondValue = industryTwo.value;

    if (!firstValue || !secondValue) {
        setStatus("Select two industries to compare.", true);
        return;
    }

    if (firstValue === secondValue) {
        setStatus("Choose two different industries.", true);
        return;
    }

    const params = new URLSearchParams();
    params.append("industry", firstValue);
    params.append("industry", secondValue);

    compareBtn.disabled = true;
    setStatus("Building charts...");

    try {
        const response = await fetch(`${apiUrl}?${params.toString()}`);
        const data = await response.json();

        if (!response.ok || data.error) {
            throw new Error(data.error || "Unable to generate the comparison.");
        }

        renderCharts(data);
    } catch (error) {
        comparisonChartData = null;
        differenceChartData = null;
        downloadComparisonBtn.disabled = true;
        downloadDifferenceBtn.disabled = true;
        setStatus(error.message, true);
    } finally {
        compareBtn.disabled = false;
    }
}

function downloadChartAsJpeg(canvas, fileName) {
    if (!canvas) {
        return;
    }

    const exportCanvas = document.createElement("canvas");
    exportCanvas.width = canvas.width;
    exportCanvas.height = canvas.height;

    const context = exportCanvas.getContext("2d");
    context.fillStyle = chartBackground;
    context.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
    context.drawImage(canvas, 0, 0);

    const link = document.createElement("a");
    link.href = exportCanvas.toDataURL("image/jpeg", 0.95);
    link.download = fileName;
    link.click();
}

compareBtn.addEventListener("click", loadComparison);
swapBtn.addEventListener("click", () => {
    const currentValue = industryOne.value;
    industryOne.value = industryTwo.value;
    industryTwo.value = currentValue;
    loadComparison();
});

downloadComparisonBtn.addEventListener("click", () => {
    downloadChartAsJpeg(comparisonCanvas, "industry-comparison.jpeg");
});

downloadDifferenceBtn.addEventListener("click", () => {
    downloadChartAsJpeg(differenceCanvas, "industry-difference.jpeg");
});

window.addEventListener("resize", () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(redrawCharts, 120);
});

setDefaultSelections();

if (!industryCount) {
    compareBtn.disabled = true;
    swapBtn.disabled = true;
    setStatus("No industries are available in the dataset.", true);
} else if (industryCount > 1) {
    loadComparison();
}
