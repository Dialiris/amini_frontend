
export interface RegisterRequest {
  username: string
  password: string
  consent: {
    accepted: true
    policy_version: '1.0'
  }
}

export interface RegistrationFormValues {
  username: string
  password: string
  consent: {
    accepted: boolean
    policy_version: '1.0'
  }
}

export interface RegisterResponse {
  id: string
  username: string
  created_at: number
}

export type RegistrationField = 'username' | 'password' | 'consent'

export type RegistrationErrors = Partial<
  Record<RegistrationField, string>
>
