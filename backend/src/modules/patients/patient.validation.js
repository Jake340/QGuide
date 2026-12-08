// Checks for the details a patient registers with.

function validName(value) {
    return typeof value === "string" && value.trim().length >= 2 && value.trim().length <= 150;
}

function validContactNumber(value) {
    if (value === undefined || value === null || value === "") return true;
    return typeof value === "string" && value.trim().length <= 30 && /^[0-9+()\-\s]{7,30}$/.test(value.trim());
}

module.exports = { validName, validContactNumber };
