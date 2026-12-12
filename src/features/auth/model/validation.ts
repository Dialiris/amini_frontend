
import type {
  RegistrationErrors,
  RegistrationFormValues,
} from '../types/auth'

export function validateRegistration(
  values: RegistrationFormValues,
): RegistrationErrors {
  const errors: RegistrationErrors = {}

  const username = values.username.trim()
  const password = values.password

  if (!username) {
    errors.username = 'Введите имя пользователя'
  } else if (username.length < 3 || username.length > 50) {
    errors.username = 'От 3 до 50 символов'
  } else if (!/^[A-Za-z0-9_.-]+$/.test(username)) {
    errors.username =
      'Допустимы только латинские буквы, цифры, точка, дефис и подчёркивание'
  } else if (!/[A-Za-z]/.test(username)) {
    errors.username = 'Добавьте хотя бы одну латинскую букву'
  }

  const passwordLength = Array.from(password).length

  if (!password) {
    errors.password = 'Введите пароль'
  } else if (passwordLength < 10 || passwordLength > 64) {
    errors.password = 'Пароль должен содержать от 10 до 64 символов'
  } else if (
    username &&
    password.toLowerCase() === username.toLowerCase()
  ) {
    errors.password = 'Пароль не должен совпадать с именем пользователя'
  }

  if (!values.consent.accepted) {
    errors.consent =
      'Необходимо принять условия обработки персональных данных'
  }

  return errors
}
