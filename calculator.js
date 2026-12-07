const ENZYME_UNITS_STORAGE_KEY = 'enzymeUnitsKey';

const form = document.getElementById('calculatorForm');
const enzymeUnitsInput = document.getElementById('enzymeUnitsPerGramFat');
const foodItemsContainer = document.getElementById('foodItems');
const foodRowTemplate = document.getElementById('foodRowTemplate');
const resultValue = document.getElementById('resultValue');
const neededEnzymeUnitsOutput = document.getElementById('neededEnzymeUnits');
const resultDetailsOutput = document.getElementById('resultDetails');
const infoDialog = document.getElementById('infoDialog');

const fatFormatter = new Intl.NumberFormat('de-DE', {maximumFractionDigits: 1});
const unitsFormatter = new Intl.NumberFormat('de-DE', {maximumFractionDigits: 0});

/**
 * Parses a German or English formatted non-negative decimal number.
 * Dots in correctly grouped numbers like "2.000" or "1.234,5" are treated as thousands separators,
 * otherwise a single comma or dot is the decimal separator.
 * Returns null for empty input and NaN for invalid input.
 */
function parseDecimal(value) {
    let normalized = value.trim();
    if (normalized === '') {
        return null;
    }
    if (/^\d{1,3}(\.\d{3})+(,\d*)?$/.test(normalized)) {
        normalized = normalized.replaceAll('.', '');
    }
    normalized = normalized.replace(',', '.');
    return /^\d*\.?\d+$|^\d+\.$/.test(normalized) ? parseFloat(normalized) : NaN;
}

function readNumber(input, {minExclusive, max} = {}) {
    const value = parseDecimal(input.value);
    let error = null;
    if (Number.isNaN(value)) {
        error = 'Keine gültige Zahl.';
    } else if (value !== null && minExclusive !== undefined && value <= minExclusive) {
        error = `Muss größer ${minExclusive} sein.`;
    } else if (value !== null && max !== undefined && value > max) {
        error = `Höchstens ${max} g.`;
    }
    input.classList.toggle('is-invalid', error !== null);
    input.setAttribute('aria-invalid', String(error !== null));
    input.nextElementSibling.textContent = error ?? '';
    return {value, error};
}

function updateFoodRows() {
    const foodRows = foodItemsContainer.querySelectorAll('.food-row');
    form.classList.toggle('single-row', foodRows.length === 1);
    foodRows.forEach((foodItem, index) => {
        const number = index + 1;
        const fatInput = foodItem.querySelector('.grams-fat-per-100g-food');
        const eatenInput = foodItem.querySelector('.eaten-grams-food');

        fatInput.setAttribute('aria-label', `Lebensmittel ${number}: Fett pro 100 g`);
        fatInput.setAttribute('aria-describedby', `fatFeedback-${number}`);
        fatInput.nextElementSibling.id = `fatFeedback-${number}`;

        eatenInput.setAttribute('aria-label', `Lebensmittel ${number}: Menge in Gramm`);
        eatenInput.setAttribute('aria-describedby', `eatenFeedback-${number}`);
        eatenInput.nextElementSibling.id = `eatenFeedback-${number}`;

        foodItem.querySelector('.remove-food-btn').setAttribute('aria-label', `Lebensmittel ${number} entfernen`);
    });
    const inputs = [...form.querySelectorAll('input')];
    inputs.forEach((input, index) => input.setAttribute('enterkeyhint', index === inputs.length - 1 ? 'done' : 'next'));
}

function addFoodItem() {
    const foodItem = foodRowTemplate.content.firstElementChild.cloneNode(true);
    foodItemsContainer.appendChild(foodItem);
    updateFoodRows();
    return foodItem;
}

function removeFoodItem(foodItem) {
    const foodRows = [...foodItemsContainer.querySelectorAll('.food-row')];
    const index = foodRows.indexOf(foodItem);
    foodItem.remove();
    (foodRows[index + 1] ?? foodRows[index - 1]).querySelector('input').focus();
    updateFoodRows();
    calculate();
}

function showResult(neededEnzymeUnits, details) {
    resultValue.classList.toggle('d-none', neededEnzymeUnits === null);
    neededEnzymeUnitsOutput.textContent = neededEnzymeUnits ?? '';
    resultDetailsOutput.textContent = details;
}

function calculate() {
    const units = readNumber(enzymeUnitsInput, {minExclusive: 0});
    if (units.value !== null && units.error === null) {
        try {
            localStorage.setItem(ENZYME_UNITS_STORAGE_KEY, enzymeUnitsInput.value.trim());
        } catch {
        }
    }

    let isComplete = units.value !== null && units.error === null;
    let hasInvalidInput = units.error !== null;
    let hasFoodInput = false;
    let totalFatGrams = 0;

    for (const row of foodItemsContainer.querySelectorAll('.food-row')) {
        const fat = readNumber(row.querySelector('.grams-fat-per-100g-food'), {max: 100});
        const eaten = readNumber(row.querySelector('.eaten-grams-food'));
        if (fat.value === null && eaten.value === null) {
            continue;
        }
        hasFoodInput = true;
        if (fat.value !== null && eaten.value !== null && fat.error === null && eaten.error === null) {
            totalFatGrams += fat.value / 100 * eaten.value;
        } else {
            isComplete = false;
            hasInvalidInput ||= fat.error !== null || eaten.error !== null;
        }
    }

    if (hasInvalidInput) {
        showResult(null, 'Bitte Eingaben prüfen.');
    } else if (units.value === null) {
        showResult(null, 'Bitte Enzymeinheiten für 1 g Fett eingeben.');
    } else if (!isComplete || !hasFoodInput) {
        showResult(null, 'Lebensmittel eingeben, um Einheiten zu berechnen.');
    } else {
        const neededUnits = Math.round(units.value * totalFatGrams);
        showResult(unitsFormatter.format(neededUnits), `für ${fatFormatter.format(totalFatGrams)} g Fett`);
    }
}

let savedUnits = null;
try {
    savedUnits = localStorage.getItem(ENZYME_UNITS_STORAGE_KEY);
} catch {
}
if (savedUnits) {
    enzymeUnitsInput.value = savedUnits;
}

const initialFoodRow = addFoodItem();
if (savedUnits) {
    initialFoodRow.querySelector('input').focus();
}

document.getElementById('addFoodBtn').addEventListener('click', () => {
    addFoodItem().querySelector('input').focus();
});

document.getElementById('newMealBtn').addEventListener('click', () => {
    foodItemsContainer.innerHTML = '';
    addFoodItem().querySelector('input').focus();
    calculate();
});

foodItemsContainer.addEventListener('click', (event) => {
    const removeButton = event.target.closest('.remove-food-btn');
    if (removeButton) {
        removeFoodItem(removeButton.closest('.food-row'));
    }
});

form.addEventListener('input', calculate);
form.addEventListener('submit', (event) => event.preventDefault());

form.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement)) {
        return;
    }
    event.preventDefault();
    const inputs = [...form.querySelectorAll('input')];
    const nextInput = inputs[inputs.indexOf(event.target) + 1];
    if (nextInput) {
        nextInput.focus();
    } else {
        event.target.blur();
    }
});

document.getElementById('openInfoBtn').addEventListener('click', () => infoDialog.showModal());
infoDialog.addEventListener('click', (event) => {
    if (event.target === infoDialog) {
        infoDialog.close();
    }
});

calculate();
