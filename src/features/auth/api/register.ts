
import { apiClient } from '../../../services/api/http-client'
import { API_ENDPOINTS } from '../../../services/api/endpoints'

import type {
  RegistrationFormValues,
  RegisterRequest,
  RegisterResponse,
} from '../types/auth'

export async function registerUser(
  values: RegistrationFormValues,
): Promise<RegisterResponse> {
  const request: RegisterRequest = {
    username: values.username.trim(),
    password: values.password,
    consent: {
      accepted: true,
      policy_version: '1.0',
    },
  }

  return apiClient.post<RegisterResponse>(
    API_ENDPOINTS.auth.register,
    request,
  )
}
