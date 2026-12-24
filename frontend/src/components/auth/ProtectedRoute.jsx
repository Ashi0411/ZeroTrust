import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { AccessDeniedState, LoadingState } from '../ui/StateFeedback'

export default function ProtectedRoute({ allowedRoles, requiredPermission, children }) {
  const { isAuthenticated, isLoading, hasAnyRole, hasPermission } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <LoadingState title="Verifying Zero Trust session…" />
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  const roleAuthorized = !allowedRoles || allowedRoles.length === 0 || hasAnyRole(...allowedRoles)
  const permAuthorized = !requiredPermission || hasPermission(requiredPermission)

  if (!roleAuthorized || !permAuthorized) {
    return (
      <AccessDeniedState
        requiredRoles={allowedRoles}
        description="Your current Zero Trust role does not grant access to this console module."
      />
    )
  }

  return children ?? <Outlet />
}
