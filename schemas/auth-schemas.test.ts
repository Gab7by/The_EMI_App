import { LoginSchema, SignUpSchema } from './auth-schemas'

describe('LoginSchema', () => {
  it('accepts a valid email and non-empty password', () => {
    const result = LoginSchema.safeParse({
      email: 'member@example.com',
      password: 'secret',
    })

    expect(result.success).toBe(true)
  })

  it('rejects an invalid email', () => {
    const result = LoginSchema.safeParse({
      email: 'not-an-email',
      password: 'secret',
    })

    expect(result.success).toBe(false)
  })

  it('rejects an empty password', () => {
    const result = LoginSchema.safeParse({
      email: 'member@example.com',
      password: '',
    })

    expect(result.success).toBe(false)
  })
})

describe('SignUpSchema', () => {
  const valid = {
    fullName: 'A Member',
    email: 'member@example.com',
    password: 'password123',
    confirmPassword: 'password123',
  }

  it('accepts matching passwords of at least eight characters', () => {
    expect(SignUpSchema.safeParse(valid).success).toBe(true)
  })

  it('rejects a short password', () => {
    const result = SignUpSchema.safeParse({
      ...valid,
      password: 'short',
      confirmPassword: 'short',
    })

    expect(result.success).toBe(false)
  })

  it('rejects mismatched passwords on the confirm field', () => {
    const result = SignUpSchema.safeParse({
      ...valid,
      confirmPassword: 'different123',
    })

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path.includes('confirmPassword'))).toBe(true)
    }
  })

  it('rejects an empty full name', () => {
    expect(SignUpSchema.safeParse({ ...valid, fullName: '' }).success).toBe(false)
  })
})
