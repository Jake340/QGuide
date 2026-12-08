// Patient-facing request limits are counted per internet address. When the system
// runs online behind the hospital Wi-Fi, every patient shares ONE public address,
// so PATIENT_RATE_LIMIT_SCALE (e.g. 30) multiplies these limits. Default 1 = local mode.
const scale = Math.max(1, Number(process.env.PATIENT_RATE_LIMIT_SCALE) || 1);

function patientLimit(base) {
    return Math.round(base * scale);
}

module.exports = { patientLimit };
