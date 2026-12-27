/**
 * Password policy helper aligned with backend Argon2id validation rules.
 */

export function evaluatePasswordRules(password = '') {
  return [
    { id: 'length', label: 'At least 8 characters', passed: password.length >= 8 && password.length <= 128 },
    { id: 'upper', label: 'At least one uppercase letter (A–Z)', passed: /[A-Z]/.test(password) },
    { id: 'lower', label: 'At least one lowercase letter (a–z)', passed: /[a-z]/.test(password) },
    { id: 'digit', label: 'At least one number (0–9)', passed: /\d/.test(password) },
    { id: 'special', label: 'At least one special character (!@#$…)', passed: /[^A-Za-z0-9]/.test(password) },
  ]
}

export function isPasswordStrong(password = '') {
  return evaluatePasswordRules(password).every((rule) => rule.passed)
}
