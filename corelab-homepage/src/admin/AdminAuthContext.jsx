import { createContext, useCallback, useContext, useState } from 'react'
import { verifyToken } from './githubApi'

const TOKEN_KEY = 'corelab_admin_token'
const AdminAuthContext = createContext(null)

/*
 * 보안: 토큰은 sessionStorage에만 보관합니다.
 * - 브라우저(탭)를 닫으면 자동으로 로그아웃됩니다. (새로고침에는 유지)
 * - 예전 버전이 localStorage에 남겨둔 토큰은 한 번 세션으로 옮긴 뒤 즉시 지웁니다.
 */
function readStoredToken() {
  try {
    const legacy = localStorage.getItem(TOKEN_KEY)
    if (legacy) {
      localStorage.removeItem(TOKEN_KEY)
      try {
        sessionStorage.setItem(TOKEN_KEY, legacy)
      } catch {
        /* noop */
      }
    }
  } catch {
    /* noop */
  }
  try {
    return sessionStorage.getItem(TOKEN_KEY) || ''
  } catch {
    return ''
  }
}

export function AdminAuthProvider({ children }) {
  const [token, setToken] = useState(readStoredToken)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState(null)

  const login = useCallback(async (newToken) => {
    setChecking(true)
    setError(null)
    try {
      await verifyToken(newToken)
      setToken(newToken)
      try {
        sessionStorage.setItem(TOKEN_KEY, newToken)
      } catch {
        /* 저장이 안 돼도 이번 세션 동안은 로그인 상태가 유지됩니다. */
      }
      return true
    } catch (err) {
      setError(err.message || '로그인에 실패했습니다.')
      return false
    } finally {
      setChecking(false)
    }
  }, [])

  const logout = useCallback(() => {
    setToken('')
    try {
      sessionStorage.removeItem(TOKEN_KEY)
      localStorage.removeItem(TOKEN_KEY)
    } catch {
      /* noop */
    }
  }, [])

  return (
    <AdminAuthContext.Provider
      value={{ isAdmin: Boolean(token), token, login, logout, checking, error }}
    >
      {children}
    </AdminAuthContext.Provider>
  )
}

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext)
  if (!ctx) throw new Error('useAdminAuth는 AdminAuthProvider 안에서만 사용할 수 있습니다.')
  return ctx
}
