import React from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import Chart from 'react-apexcharts'
import { motion } from 'framer-motion'
import './App.css'

const API_BASE = '/api'

async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  })

  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(data.message || 'Request failed')
  }
  return data
}

function getLeaveDays(startDate, endDate) {
  const start = new Date(startDate)
  const end = new Date(endDate)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return 0
  return Math.floor((end - start) / (24 * 60 * 60 * 1000)) + 1
}

function App() {
  const [users, setUsers] = useState([])
  const [leaves, setLeaves] = useState([])
  const [leaveTypeConfigs, setLeaveTypeConfigs] = useState([])
  const [holidayCalendar, setHolidayCalendar] = useState([])
  const [notifications, setNotifications] = useState([])
  const [currentUser, setCurrentUser] = useState(null)

  const [loading, setLoading] = useState(true)
  const [apiError, setApiError] = useState('')

  const [loginForm, setLoginForm] = useState({ email: '', password: '' })
  const [loginError, setLoginError] = useState('')

  const [employeeView, setEmployeeView] = useState('dashboard')
  const [editingLeaveId, setEditingLeaveId] = useState(null)
  const [managerView, setManagerView] = useState('dashboard')
  const [selectedManagerLeaveId, setSelectedManagerLeaveId] = useState(null)
  const [selectedTeamMemberId, setSelectedTeamMemberId] = useState(null)
  const [adminView, setAdminView] = useState('dashboard')
  const [editingUserId, setEditingUserId] = useState(null)
  const [selectedCompanyPersonId, setSelectedCompanyPersonId] = useState(null)
  const [selectedAdminInsight, setSelectedAdminInsight] = useState('employees')
  const [dashboardSearch, setDashboardSearch] = useState('')
  const [dateRange, setDateRange] = useState('30d')

  const [newLeave, setNewLeave] = useState({ type: '', startDate: '', endDate: '', reason: '' })
  const [newUser, setNewUser] = useState({
    name: '',
    email: '',
    password: '',
    role: 'employee',
    managerId: '',
    department: 'Engineering',
    leaveBalance: 12,
  })

  const managers = useMemo(() => users.filter((user) => user.role === 'manager'), [users])
  const hasHistoryGuard = useRef(false)
  const employees = useMemo(() => users.filter((user) => user.role === 'employee'), [users])
  const usersById = useMemo(() => users.reduce((acc, user) => ({ ...acc, [user.id]: user }), {}), [users])
  const leaveTypes = useMemo(() => leaveTypeConfigs.map((item) => item.type), [leaveTypeConfigs])
  const leaveTypeLimits = useMemo(
    () => leaveTypeConfigs.reduce((acc, item) => ({ ...acc, [item.type]: Number(item.maxLimit || 0) }), {}),
    [leaveTypeConfigs],
  )
  const leaveTypeColors = useMemo(
    () => leaveTypeConfigs.reduce((acc, item) => ({ ...acc, [item.type]: item.color || '#0d4076' }), {}),
    [leaveTypeConfigs],
  )
  const ensureAuthHistoryGuard = () => {
    if (hasHistoryGuard.current) return
    window.history.pushState({ ...(window.history.state || {}), authGuard: true }, '', window.location.href)
    hasHistoryGuard.current = true
  }

  const loadBootstrap = async () => {
    try {
      const data = await apiRequest('/bootstrap')
      setUsers(data.users || [])
      setLeaves(data.leaves || [])
      setLeaveTypeConfigs(data.leaveTypes || [])
      setHolidayCalendar(data.holidays || [])
      setNotifications(data.notifications || [])
    } catch (error) {
      setApiError(error.message)
    }
  }

  useEffect(() => {
    const restoreSession = async () => {
      setLoading(true)
      setApiError('')
      try {
        const sessionData = await apiRequest('/auth/me')
        const authenticatedUser = sessionData?.user || sessionData
        if (authenticatedUser?.role) {
          setCurrentUser(authenticatedUser)
          await loadBootstrap()
        }
      } catch (_error) {
        setCurrentUser(null)
      } finally {
        setLoading(false)
      }
    }

    restoreSession()
  }, [])

  useEffect(() => {
    if (!newLeave.type && leaveTypes.length > 0) {
      setNewLeave((prev) => ({ ...prev, type: leaveTypes[0] }))
    }
  }, [leaveTypes, newLeave.type])

  useEffect(() => {
    if (newUser.role === 'employee' && !newUser.managerId && managers.length > 0) {
      setNewUser((prev) => ({ ...prev, managerId: managers[0].id }))
    }
  }, [newUser.role, newUser.managerId, managers])

  useEffect(() => {
    if (!currentUser) {
      hasHistoryGuard.current = false
      return
    }
    // Keep restored sessions guarded as well.
    ensureAuthHistoryGuard()
  }, [currentUser])

  const renderStatusBadge = (status) => {
    const classMap = { Pending: 'status pending', Approved: 'status approved', Rejected: 'status rejected', Cancelled: 'status cancelled' }
    return <span className={classMap[status] ?? 'status'}>{status}</span>
  }

  const resetNewUserForm = () => {
    setNewUser({
      name: '',
      email: '',
      password: '',
      role: 'employee',
      managerId: managers[0]?.id || '',
      department: 'Engineering',
      leaveBalance: 12,
    })
    setEditingUserId(null)
  }

  const handleLogin = async (event) => {
    event.preventDefault()
    const email = loginForm.email.trim().toLowerCase()
    const password = loginForm.password
    if (!email || !password) return setLoginError('Please enter email and password.')

    try {
      const loginResult = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      })
      const authenticatedUser = loginResult?.user || loginResult
      if (!authenticatedUser?.role) {
        throw new Error('Invalid login response from server.')
      }

      // Guard history immediately for very fast Back clicks after login.
      ensureAuthHistoryGuard()
      setCurrentUser(authenticatedUser)
      setEmployeeView('dashboard')
      setEditingLeaveId(null)
      setManagerView('dashboard')
      setSelectedManagerLeaveId(null)
      setSelectedTeamMemberId(null)
      setSelectedCompanyPersonId(null)
      setSelectedAdminInsight('employees')
      setAdminView('dashboard')
      setLoginError('')
      await loadBootstrap()

      if (authenticatedUser.role === 'employee') {
        const employeeNotifications = await apiRequest(`/notifications?employeeId=${authenticatedUser.id}`)
        setNotifications((prev) => [...employeeNotifications, ...prev.filter((item) => item.employeeId !== authenticatedUser.id)])
      }
    } catch (error) {
      setLoginError(error.message)
    }
  }

  const handleLogout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' })
    } catch (_error) {
      // Ignore logout API errors and clear local state anyway.
    }
    setCurrentUser(null)
    setLoginForm({ email: '', password: '' })
    setEditingLeaveId(null)
    setManagerView('dashboard')
    setSelectedManagerLeaveId(null)
    setSelectedTeamMemberId(null)
    setSelectedCompanyPersonId(null)
    setSelectedAdminInsight('employees')
    setAdminView('dashboard')
    setLoginError('')
    setApiError('')
  }

  const submitLeaveRequest = async (event) => {
    event.preventDefault()
    if (!newLeave.type || !newLeave.startDate || !newLeave.endDate) return
    if (new Date(newLeave.endDate) < new Date(newLeave.startDate)) return

    try {
      if (editingLeaveId) {
        await apiRequest(`/leaves/${editingLeaveId}`, {
          method: 'PUT',
          body: JSON.stringify({
            type: newLeave.type,
            startDate: newLeave.startDate,
            endDate: newLeave.endDate,
            reason: newLeave.reason.trim(),
          }),
        })
        setEditingLeaveId(null)
      } else {
        await apiRequest('/leaves', {
          method: 'POST',
          body: JSON.stringify({
            employeeId: currentUser.id,
            type: newLeave.type,
            startDate: newLeave.startDate,
            endDate: newLeave.endDate,
            reason: newLeave.reason.trim(),
          }),
        })
      }

      await loadBootstrap()
      setNewLeave({ type: leaveTypes[0] || '', startDate: '', endDate: '', reason: '' })
      setEmployeeView('myLeaves')
    } catch (error) {
      setApiError(error.message)
    }
  }

  const startLeaveEdit = (leave) => {
    setEditingLeaveId(leave.id)
    setNewLeave({ type: leave.type, startDate: leave.startDate, endDate: leave.endDate, reason: leave.reason })
    setEmployeeView('apply')
  }

  const cancelLeaveRequest = async (leaveId) => {
    try {
      await apiRequest(`/leaves/${leaveId}/cancel`, { method: 'PUT' })
      await loadBootstrap()
    } catch (error) {
      setApiError(error.message)
    }
  }

  const changeLeaveStatus = async (leaveId, status) => {
    try {
      await apiRequest(`/leaves/${leaveId}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      })
      await loadBootstrap()
    } catch (error) {
      setApiError(error.message)
    }
  }

  const saveUser = async (event) => {
    event.preventDefault()
    const name = newUser.name.trim()
    const email = newUser.email.trim().toLowerCase()
    const password = newUser.password.trim()
    if (!name || !email || !password) return

    const payload = {
      name,
      email,
      password,
      role: newUser.role,
      department: newUser.department || 'General',
      managerId: newUser.role === 'employee' ? newUser.managerId : '',
      leaveBalance: newUser.role === 'employee' ? Number(newUser.leaveBalance) || 0 : 0,
    }

    try {
      if (editingUserId) {
        const updated = await apiRequest(`/users/${editingUserId}`, { method: 'PUT', body: JSON.stringify(payload) })
        if (currentUser?.id === editingUserId) setCurrentUser(updated)
      } else {
        await apiRequest('/users', { method: 'POST', body: JSON.stringify(payload) })
      }
      await loadBootstrap()
      resetNewUserForm()
    } catch (error) {
      setApiError(error.message)
    }
  }

  const startUserEdit = (user) => {
    setEditingUserId(user.id)
    setAdminView('userManagement')
    setNewUser({
      name: user.name,
      email: user.email,
      password: user.password,
      role: user.role,
      managerId: user.managerId || '',
      department: user.department || 'General',
      leaveBalance: user.leaveBalance || 0,
    })
  }

  const deleteUser = async (userId) => {
    if (currentUser?.id === userId) return
    try {
      await apiRequest(`/users/${userId}`, { method: 'DELETE' })
      await loadBootstrap()
      if (editingUserId === userId) resetNewUserForm()
    } catch (error) {
      setApiError(error.message)
    }
  }

  const markNotificationRead = async (notificationId) => {
    try {
      await apiRequest(`/notifications/${notificationId}/read`, { method: 'PUT' })
      setNotifications((previous) => previous.map((item) => (item.id === notificationId ? { ...item, read: true } : item)))
    } catch (error) {
      setApiError(error.message)
    }
  }

  const markAllNotificationsRead = async (employeeId) => {
    try {
      const updated = await apiRequest(`/notifications/employee/${employeeId}/read-all`, { method: 'PUT' })
      setNotifications((previous) => [...updated, ...previous.filter((item) => item.employeeId !== employeeId)])
    } catch (error) {
      setApiError(error.message)
    }
  }

  if (loading) {
    return (
      <div className="app-shell">
        <section className="login-card">
          <h1>Leave Management Dashboard</h1>
          <p className="subtitle">Loading data...</p>
        </section>
      </div>
    )
  }

  if (!currentUser) {
    return (
      <div className="app-shell">
        <section className="login-card">
          <h1>Leave Management Dashboard</h1>
          <form onSubmit={handleLogin} className="form-grid">
            <label>Email<input type="email" value={loginForm.email} onChange={(event) => setLoginForm((prev) => ({ ...prev, email: event.target.value }))} /></label>
            <label>Password<input type="password" value={loginForm.password} onChange={(event) => setLoginForm((prev) => ({ ...prev, password: event.target.value }))} /></label>
            <button type="submit">Login</button>
            {loginError && <p className="error-text">{loginError}</p>}
            {apiError && <p className="error-text">{apiError}</p>}
          </form>
        </section>
      </div>
    )
  }

  const employeeLeaves = currentUser.role === 'employee' ? leaves.filter((leave) => leave.employeeId === currentUser.id).sort((a, b) => new Date(b.submittedOn) - new Date(a.submittedOn)) : []
  const teamEmployeeIds = employees.filter((employee) => employee.managerId === currentUser.id).map((employee) => employee.id)
  const teamLeaves = leaves.filter((leave) => teamEmployeeIds.includes(leave.employeeId)).sort((a, b) => new Date(b.submittedOn) - new Date(a.submittedOn))
  const pendingManagerLeaves = teamLeaves.filter((leave) => leave.status === 'Pending')
  const approvedManagerLeaves = teamLeaves.filter((leave) => leave.status === 'Approved').sort((a, b) => new Date(a.startDate) - new Date(b.startDate))
  const selectedManagerLeave = selectedManagerLeaveId ? teamLeaves.find((leave) => leave.id === selectedManagerLeaveId) : null
  const managerTeamMembers = employees.filter((employee) => employee.managerId === currentUser.id)
  const selectedTeamMember = selectedTeamMemberId ? managerTeamMembers.find((member) => member.id === selectedTeamMemberId) : null
  const selectedTeamMemberHistory = selectedTeamMember ? teamLeaves.filter((leave) => leave.employeeId === selectedTeamMember.id) : []
  const today = new Date().toISOString().slice(0, 10)
  const currentEmployee = usersById[currentUser.id]
  const approvedEmployeeDays = employeeLeaves.filter((leave) => leave.status === 'Approved').reduce((total, leave) => total + getLeaveDays(leave.startDate, leave.endDate), 0)
  const remainingEmployeeDays = Math.max(currentEmployee?.leaveBalance || 0, 0)
  const totalBalanceDays = remainingEmployeeDays + approvedEmployeeDays
  const upcomingHolidays = holidayCalendar.filter((holiday) => holiday.date >= today).slice(0, 5)
  const recentActivity = employeeLeaves.slice(0, 5)
  const leaveBalanceRows = leaveTypeConfigs.map((leaveType) => {
    const used = employeeLeaves.filter((leave) => leave.type === leaveType.type && leave.status === 'Approved').reduce((total, leave) => total + getLeaveDays(leave.startDate, leave.endDate), 0)
    const allocated = leaveTypeLimits[leaveType.type] || 0
    return { type: leaveType.type, allocated, used, remaining: Math.max(allocated - used, 0) }
  })
  const pieUsage = leaveTypeConfigs.map((leaveType) => {
    const used = employeeLeaves.filter((leave) => leave.type === leaveType.type && leave.status === 'Approved').reduce((total, leave) => total + getLeaveDays(leave.startDate, leave.endDate), 0)
    return { type: leaveType.type, used }
  })
  const pieTotal = pieUsage.reduce((sum, item) => sum + item.used, 0)
  let pieStart = 0
  const pieSlices = pieUsage.map((item, index) => {
    const fallback = ['#0d4076', '#ca2e32', '#0a315a', '#1a4e86']
    const color = leaveTypeColors[item.type] || fallback[index % fallback.length]
    const percent = pieTotal > 0 ? (item.used / pieTotal) * 100 : 100 / Math.max(pieUsage.length, 1)
    const slice = `${color} ${pieStart}% ${pieStart + percent}%`
    pieStart += percent
    return slice
  })
  const pieChartStyle = { background: `conic-gradient(${pieSlices.join(', ')})` }
  const companyHolidays = holidayCalendar.filter((holiday) => holiday.kind === 'Company Holiday')
  const optionalHolidays = holidayCalendar.filter((holiday) => holiday.kind === 'Optional Holiday')
  const teamAvailability = managerTeamMembers.map((member) => {
    const onLeaveNow = approvedManagerLeaves.find((leave) => leave.employeeId === member.id && leave.startDate <= today && leave.endDate >= today)
    const upcomingLeave = approvedManagerLeaves.find((leave) => leave.employeeId === member.id && leave.startDate > today)
    return { member, onLeaveNow, upcomingLeave }
  })
  const overlappingLeaves = []
  for (let i = 0; i < approvedManagerLeaves.length; i += 1) {
    for (let j = i + 1; j < approvedManagerLeaves.length; j += 1) {
      const first = approvedManagerLeaves[i]
      const second = approvedManagerLeaves[j]
      if (first.employeeId === second.employeeId) continue
      const overlap = !(first.endDate < second.startDate || second.endDate < first.startDate)
      if (overlap) overlappingLeaves.push({ first, second })
    }
  }
  const next7Date = new Date()
  next7Date.setDate(next7Date.getDate() + 7)
  const next7DateText = next7Date.toISOString().slice(0, 10)
  const teamOnLeaveToday = teamAvailability.filter((item) => item.onLeaveNow)
  const upcomingTeamLeaves7 = approvedManagerLeaves.filter((leave) => leave.startDate > today && leave.startDate <= next7DateText)
  const availableTodayCount = Math.max(managerTeamMembers.length - teamOnLeaveToday.length, 0)
  const managerConflictAlerts = overlappingLeaves.length
  const managerAvailabilityCards = managerTeamMembers.map((member) => {
    const activeLeave = approvedManagerLeaves.find((leave) => leave.employeeId === member.id && leave.startDate <= today && leave.endDate >= today)
    const upcomingLeave = approvedManagerLeaves.find((leave) => leave.employeeId === member.id && leave.startDate > today)
    const isHalfDay = !!(activeLeave && activeLeave.type && activeLeave.type.toLowerCase().includes('half'))
    const status = activeLeave ? (isHalfDay ? 'Half Day' : 'On Leave') : 'Available'
    return { member, status, activeLeave, upcomingLeave }
  })
  const managerMonthPoints = (() => {
    const labels = []
    const counts = {}
    const now = new Date()
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      const label = d.toLocaleString('en-US', { month: 'short' })
      labels.push({ key, label })
      counts[key] = 0
    }
    teamLeaves.forEach((leave) => {
      if (!leave.submittedOn) return
      const key = leave.submittedOn.slice(0, 7)
      if (Object.prototype.hasOwnProperty.call(counts, key)) counts[key] += 1
    })
    return labels.map(({ key, label }) => ({ key, month: label, requests: counts[key] }))
  })()
  const managerEmployeeUsageData = managerTeamMembers.map((member) => {
    const days = teamLeaves
      .filter((leave) => leave.employeeId === member.id && leave.status === 'Approved')
      .reduce((sum, leave) => sum + getLeaveDays(leave.startDate, leave.endDate), 0)
    return { name: member.name, days }
  })
  const avgPendingAgeDays = pendingManagerLeaves.length > 0
    ? Math.round(pendingManagerLeaves.reduce((sum, leave) => sum + getLeaveDays(leave.submittedOn, today), 0) / pendingManagerLeaves.length)
    : 0
  const managerApprovalSpeed = Math.max(0, Math.min(100, 100 - (avgPendingAgeDays * 8)))
  const managerAnalyticsAreaOptions = {
    chart: { toolbar: { show: false }, type: 'area' },
    stroke: { curve: 'smooth', width: 3 },
    fill: { type: 'gradient', gradient: { opacityFrom: 0.32, opacityTo: 0.06, stops: [0, 100] } },
    colors: ['#0d4076'],
    xaxis: { categories: managerMonthPoints.map((item) => item.month) },
    yaxis: { min: 0, forceNiceScale: true, decimalsInFloat: 0 },
    dataLabels: { enabled: false },
    grid: { borderColor: 'rgba(13, 64, 118, 0.18)' },
  }
  const managerAnalyticsAreaSeries = [{ name: 'Leave Requests', data: managerMonthPoints.map((item) => item.requests) }]
  const managerAnalyticsBarOptions = {
    chart: { toolbar: { show: false }, type: 'bar' },
    plotOptions: { bar: { borderRadius: 6 } },
    colors: ['#0a315a'],
    xaxis: { categories: managerEmployeeUsageData.map((item) => item.name) },
    dataLabels: { enabled: true },
    grid: { borderColor: 'rgba(13, 64, 118, 0.18)' },
  }
  const managerAnalyticsBarSeries = [{ name: 'Approved Leave Days', data: managerEmployeeUsageData.map((item) => item.days) }]
  const managerApprovalSpeedOptions = {
    chart: { toolbar: { show: false }, type: 'radialBar' },
    labels: ['Approval Speed'],
    colors: ['#2f855a'],
    plotOptions: {
      radialBar: {
        hollow: { size: '62%' },
        track: { background: 'rgba(47, 133, 90, 0.14)' },
        dataLabels: {
          name: { fontSize: '13px' },
          value: { fontSize: '26px', formatter: (value) => `${Math.round(value)}%` },
        },
      },
    },
  }
  const managerCalendarDays = Array.from({ length: 14 }, (_, index) => {
    const d = new Date()
    d.setDate(d.getDate() + index)
    const dayText = d.toISOString().slice(0, 10)
    const optionalHoliday = optionalHolidays.find((holiday) => holiday.date === dayText)
    const dayLeaves = approvedManagerLeaves.filter((leave) => leave.startDate <= dayText && leave.endDate >= dayText)
    const onLeaveNames = dayLeaves.map((leave) => usersById[leave.employeeId]?.name || 'Unknown')
    const onLeaveCount = onLeaveNames.length
    const status = optionalHoliday ? 'optional' : onLeaveCount > 0 ? 'leave' : 'available'
    return { date: dayText, label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), onLeaveCount, onLeaveNames, status }
  })
  const escalationAlerts = pendingManagerLeaves.filter((leave) => getLeaveDays(leave.submittedOn, today) > 3)
  const managerTimeline = [
    ...pendingManagerLeaves.slice(0, 3).map((leave) => ({
      type: 'New leave request',
      message: `${usersById[leave.employeeId]?.name || 'Employee'} submitted ${leave.type} leave (${leave.startDate} to ${leave.endDate}).`,
      date: leave.submittedOn,
      tone: 'up',
    })),
    ...teamLeaves.filter((leave) => leave.status === 'Cancelled').slice(0, 2).map((leave) => ({
      type: 'Leave cancelled',
      message: `${usersById[leave.employeeId]?.name || 'Employee'} cancelled leave (${leave.startDate} to ${leave.endDate}).`,
      date: leave.submittedOn,
      tone: 'down',
    })),
    ...teamLeaves.filter((leave) => leave.status === 'Pending').slice(0, 2).map((leave) => ({
      type: 'Leave modified',
      message: `${usersById[leave.employeeId]?.name || 'Employee'} updated a pending leave request.`,
      date: leave.submittedOn,
      tone: 'flat',
    })),
    ...escalationAlerts.slice(0, 2).map((leave) => ({
      type: 'Escalation alert',
      message: `Pending request from ${usersById[leave.employeeId]?.name || 'Employee'} is older than 3 days.`,
      date: leave.submittedOn,
      tone: 'down',
    })),
  ].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 8)
  const managerOverviewRows = managerTeamMembers.map((member) => {
    const memberLeaves = teamLeaves.filter((leave) => leave.employeeId === member.id)
    const memberUpcoming = approvedManagerLeaves.find((leave) => leave.employeeId === member.id && leave.startDate > today)
    const approvedUsedDays = memberLeaves
      .filter((leave) => leave.status === 'Approved')
      .reduce((sum, leave) => sum + getLeaveDays(leave.startDate, leave.endDate), 0)
    const totalConfiguredAllocation = leaveTypeConfigs.reduce((sum, leaveType) => sum + Number(leaveType.maxLimit || 0), 0)
    const derivedRemainingBalance = totalConfiguredAllocation > 0
      ? Math.max(totalConfiguredAllocation - approvedUsedDays, 0)
      : Math.max(member.leaveBalance || 0, 0)
    const activeMonthDays = Number(today.slice(8, 10))
    const memberLeaveDaysMonth = memberLeaves
      .filter((leave) => leave.status === 'Approved' && leave.startDate <= today && leave.endDate >= monthStart)
      .reduce((sum, leave) => {
        const overlapStart = leave.startDate > monthStart ? leave.startDate : monthStart
        const overlapEnd = leave.endDate < today ? leave.endDate : today
        return sum + getLeaveDays(overlapStart, overlapEnd)
      }, 0)
    const attendancePercent = activeMonthDays > 0 ? Math.max(0, Math.round(((activeMonthDays - memberLeaveDaysMonth) / activeMonthDays) * 100)) : 100
    return {
      id: member.id,
      name: member.name,
      leaveBalance: derivedRemainingBalance,
      leaveHistoryCount: memberLeaves.length,
      attendancePercent,
      upcomingLeave: memberUpcoming ? `${memberUpcoming.startDate} to ${memberUpcoming.endDate}` : 'None',
    }
  })
  const managerKpiCards = [
    { title: 'Total Team Members', value: managerTeamMembers.length, subtitle: 'Direct reports under you', icon: '👥', tone: 'blue', targetView: 'teamMembers' },
    { title: 'Pending Approvals', value: pendingManagerLeaves.length, subtitle: 'Requests waiting decision', icon: '⏳', tone: 'orange', targetView: 'pendingApprovals' },
    { title: 'On Leave Today', value: teamOnLeaveToday.length, subtitle: 'Team members unavailable', icon: '🧳', tone: 'red', targetView: 'teamLeaveCalendar' },
    { title: 'Upcoming Leaves (7 Days)', value: upcomingTeamLeaves7.length, subtitle: 'Planned upcoming absences', icon: '📅', tone: 'violet', targetView: 'teamLeaveCalendar' },
    { title: 'Available Today', value: availableTodayCount, subtitle: 'Ready and available now', icon: '✅', tone: 'teal', targetView: 'teamLeaveCalendar' },
    { title: 'Leave Conflict Alerts', value: managerConflictAlerts, subtitle: 'Overlapping approved leaves', icon: '⚠️', tone: 'cyan', targetView: 'teamLeaveCalendar' },
  ]
  const employeeNotifications = notifications.filter((item) => item.employeeId === currentUser.id).sort((a, b) => new Date(b.createdOn) - new Date(a.createdOn))
  const unreadEmployeeNotifications = employeeNotifications.filter((item) => !item.read)
  const approvedLeavesToday = leaves.filter((leave) => leave.status === 'Approved' && leave.startDate <= today && leave.endDate >= today)
  const employeesOnLeaveToday = new Set(approvedLeavesToday.map((leave) => leave.employeeId)).size
  const pendingApprovalsCount = leaves.filter((leave) => leave.status === 'Pending').length
  const monthStart = `${today.slice(0, 7)}-01`
  const totalLeaveRequestsThisMonth = leaves.filter((leave) => leave.submittedOn >= monthStart && leave.submittedOn <= today).length
  const chartPalette = ['#0d4076', '#ca2e32', '#1a4e86', '#0a315a', '#f59e0b', '#2f855a']
  const monthlyLeaveTrendPoints = (() => {
    const labels = []
    const counts = {}
    const now = new Date()
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      const label = d.toLocaleString('en-US', { month: 'short' })
      labels.push({ key, label })
      counts[key] = 0
    }
    leaves.forEach((leave) => {
      if (!leave.submittedOn) return
      const key = leave.submittedOn.slice(0, 7)
      if (Object.prototype.hasOwnProperty.call(counts, key)) counts[key] += 1
    })
    return labels.map(({ key, label }) => ({ key, month: label, requests: counts[key] }))
  })()
  const leaveTypeDistribution = leaveTypeConfigs.map((leaveType, index) => {
    const usedDays = leaves
      .filter((leave) => leave.type === leaveType.type && leave.status === 'Approved')
      .reduce((total, leave) => total + getLeaveDays(leave.startDate, leave.endDate), 0)
    return {
      name: leaveType.type,
      value: usedDays,
      fill: leaveTypeColors[leaveType.type] || chartPalette[index % chartPalette.length],
    }
  }).filter((item) => item.value > 0)
  const departmentLeaveUsage = employees.reduce((acc, employee) => {
    const department = employee.department || 'General'
    const usedDays = leaves
      .filter((leave) => leave.employeeId === employee.id && leave.status === 'Approved')
      .reduce((total, leave) => total + getLeaveDays(leave.startDate, leave.endDate), 0)
    acc[department] = (acc[department] || 0) + usedDays
    return acc
  }, {})
  const departmentLeaveData = Object.entries(departmentLeaveUsage)
    .map(([department, days]) => ({ department, days }))
    .sort((a, b) => b.days - a.days)
  const approvedCount = leaves.filter((leave) => leave.status === 'Approved').length
  const rejectedCount = leaves.filter((leave) => leave.status === 'Rejected').length
  const resolvedCount = approvedCount + rejectedCount
  const approvalRatePercent = resolvedCount > 0 ? Number(((approvedCount / resolvedCount) * 100).toFixed(1)) : 0
  const previousMonthRequests = monthlyLeaveTrendPoints[monthlyLeaveTrendPoints.length - 2]?.requests || 0
  const currentMonthRequests = monthlyLeaveTrendPoints[monthlyLeaveTrendPoints.length - 1]?.requests || 0
  const requestDelta = currentMonthRequests - previousMonthRequests
  const attendanceVsLeaveByMonth = monthlyLeaveTrendPoints.map((point) => {
    const [yearText, monthText] = point.key.split('-')
    const year = Number(yearText)
    const month = Number(monthText)
    const periodStart = `${point.key}-01`
    const monthLastDay = new Date(year, month, 0).getDate()
    const periodEnd = point.key === today.slice(0, 7) ? today : `${point.key}-${String(monthLastDay).padStart(2, '0')}`
    const activeDays = point.key === today.slice(0, 7) ? Number(today.slice(8, 10)) : monthLastDay
    const leaveDays = leaves
      .filter((leave) => leave.status === 'Approved' && leave.startDate <= periodEnd && leave.endDate >= periodStart)
      .reduce((sum, leave) => {
        const overlapStart = leave.startDate > periodStart ? leave.startDate : periodStart
        const overlapEnd = leave.endDate < periodEnd ? leave.endDate : periodEnd
        return sum + getLeaveDays(overlapStart, overlapEnd)
      }, 0)
    const totalPersonDays = employees.length * activeDays
    return {
      month: point.month,
      leaveDays,
      attendanceDays: Math.max(totalPersonDays - leaveDays, 0),
    }
  })
  const monthlyLeaveTrendOptions = {
    chart: { toolbar: { show: false }, type: 'area' },
    fill: {
      type: 'gradient',
      gradient: {
        shadeIntensity: 1,
        opacityFrom: 0.35,
        opacityTo: 0.08,
        stops: [0, 90, 100],
      },
    },
    stroke: { curve: 'smooth', width: 3 },
    colors: ['#0d4076'],
    xaxis: { categories: monthlyLeaveTrendPoints.map((item) => item.month) },
    yaxis: { min: 0, forceNiceScale: true, decimalsInFloat: 0 },
    dataLabels: { enabled: true, offsetY: -6, style: { fontSize: '10px' } },
    grid: { borderColor: 'rgba(13, 64, 118, 0.18)' },
    markers: { size: 4, strokeWidth: 0, hover: { sizeOffset: 2 } },
    legend: { show: false },
  }
  const monthlyLeaveTrendSeries = [{ name: 'Requests', data: monthlyLeaveTrendPoints.map((item) => item.requests) }]
  const leaveTypeDistributionOptions = {
    chart: { toolbar: { show: false } },
    labels: leaveTypeDistribution.map((item) => item.name),
    colors: leaveTypeDistribution.map((item) => item.fill),
    plotOptions: { pie: { donut: { size: '64%' } } },
    legend: { position: 'bottom', markers: { width: 10, height: 10, radius: 99 } },
    dataLabels: { enabled: true },
    states: { hover: { filter: { type: 'lighten', value: 0.08 } } },
  }
  const leaveTypeDistributionSeries = leaveTypeDistribution.map((item) => item.value)
  const departmentLeaveOptions = {
    chart: { toolbar: { show: false } },
    plotOptions: { bar: { horizontal: true, borderRadius: 4 } },
    colors: ['#1a4e86'],
    xaxis: { categories: departmentLeaveData.map((item) => item.department) },
    dataLabels: { enabled: true },
    grid: { borderColor: 'rgba(13, 64, 118, 0.18)' },
    states: { hover: { filter: { type: 'lighten', value: 0.08 } } },
  }
  const departmentLeaveSeries = [{ name: 'Used Days', data: departmentLeaveData.map((item) => item.days) }]
  const approvalRejectionOptions = {
    chart: { toolbar: { show: false }, type: 'radialBar' },
    colors: ['#0d4076'],
    labels: ['Approval Rate'],
    plotOptions: {
      radialBar: {
        startAngle: -120,
        endAngle: 120,
        hollow: { size: '62%' },
        track: { background: 'rgba(13, 64, 118, 0.12)' },
        dataLabels: {
          name: { fontSize: '14px' },
          value: {
            fontSize: '30px',
            fontWeight: 700,
            formatter: (value) => `${Math.round(value)}%`,
          },
        },
      },
    },
    fill: { type: 'gradient', gradient: { shade: 'light', shadeIntensity: 0.2, opacityFrom: 1, opacityTo: 0.75 } },
  }
  const approvalRejectionSeries = [approvalRatePercent]
  const attendanceVsLeaveOptions = {
    chart: { toolbar: { show: false }, stacked: true, type: 'bar' },
    colors: ['#2f855a', '#f59e0b'],
    plotOptions: { bar: { borderRadius: 4, columnWidth: '45%' } },
    xaxis: { categories: attendanceVsLeaveByMonth.map((item) => item.month) },
    dataLabels: { enabled: true },
    grid: { borderColor: 'rgba(13, 64, 118, 0.18)' },
    legend: { position: 'bottom', markers: { width: 10, height: 10, radius: 99 } },
    states: { hover: { filter: { type: 'lighten', value: 0.08 } } },
  }
  const attendanceVsLeaveSeries = [
    { name: 'Attendance Days', data: attendanceVsLeaveByMonth.map((item) => item.attendanceDays) },
    { name: 'Leave Days', data: attendanceVsLeaveByMonth.map((item) => item.leaveDays) },
  ]
  const adminKpiCards = [
    { key: 'employees', title: 'Total Employees', value: employees.length, trend: '↑ Team strength', trendType: 'up', tone: 'teal' },
    { key: 'managers', title: 'Total Managers', value: managers.length, trend: '↑ Leadership coverage', trendType: 'up', tone: 'blue' },
    { key: 'leaveToday', title: 'Leave Today', value: approvedLeavesToday.length, trend: approvedLeavesToday.length > 0 ? '↑ Active leave today' : '→ No leave today', trendType: approvedLeavesToday.length > 0 ? 'up' : 'flat', tone: 'orange' },
    { key: 'pending', title: 'Pending Approvals', value: pendingApprovalsCount, trend: pendingApprovalsCount > 0 ? '↓ Action required' : '↑ Queue clear', trendType: pendingApprovalsCount > 0 ? 'down' : 'up', tone: 'red' },
    { key: 'onLeaveEmployees', title: 'Employees On Leave Today', value: employeesOnLeaveToday, trend: employeesOnLeaveToday > 0 ? '↑ Capacity impact' : '→ Full attendance', trendType: employeesOnLeaveToday > 0 ? 'up' : 'flat', tone: 'violet' },
    { key: 'monthRequests', title: 'Leave Requests This Month', value: totalLeaveRequestsThisMonth, trend: requestDelta >= 0 ? `↑ +${requestDelta} vs last month` : `↓ ${Math.abs(requestDelta)} vs last month`, trendType: requestDelta >= 0 ? 'up' : 'down', tone: 'cyan' },
  ]
  const adminLeaveTodayRows = approvedLeavesToday.map((leave) => ({
    ...leave,
    employeeName: usersById[leave.employeeId]?.name || 'Unknown',
  }))
  const adminPendingRows = leaves
    .filter((leave) => leave.status === 'Pending')
    .map((leave) => ({ ...leave, employeeName: usersById[leave.employeeId]?.name || 'Unknown' }))
    .sort((a, b) => new Date(b.submittedOn) - new Date(a.submittedOn))
  const adminOnLeaveEmployeesRows = users.filter((user) => approvedLeavesToday.some((leave) => leave.employeeId === user.id))
  const adminMonthRequestsRows = leaves
    .filter((leave) => leave.submittedOn >= monthStart && leave.submittedOn <= today)
    .map((leave) => ({ ...leave, employeeName: usersById[leave.employeeId]?.name || 'Unknown' }))
    .sort((a, b) => new Date(b.submittedOn) - new Date(a.submittedOn))
  const navNotificationCount = currentUser.role === 'employee'
    ? unreadEmployeeNotifications.length
    : currentUser.role === 'manager'
      ? pendingManagerLeaves.length
      : pendingApprovalsCount
  const companyPeople = [...users].sort((a, b) => a.name.localeCompare(b.name))
  const selectedCompanyPerson = selectedCompanyPersonId ? usersById[selectedCompanyPersonId] : null
  const selectedCompanyPersonLeaves = selectedCompanyPersonId
    ? leaves.filter((leave) => leave.employeeId === selectedCompanyPersonId).sort((a, b) => new Date(b.submittedOn) - new Date(a.submittedOn))
    : []
  const motionContainer = {
    hidden: { opacity: 0 },
    show: { opacity: 1, transition: { staggerChildren: 0.08, delayChildren: 0.06 } },
  }
  const motionItem = {
    hidden: { opacity: 0, y: 18 },
    show: { opacity: 1, y: 0, transition: { duration: 0.42, ease: 'easeOut' } },
  }

  return (
    <div className="dashboard-shell modern-shell">
      <header className="topbar topbar-modern">
        <div className="topbar-brand">
          <h1>{currentUser.role[0].toUpperCase() + currentUser.role.slice(1)} Dashboard</h1>
          <p className="subtitle">Welcome, {currentUser.name}</p>
          {apiError && <p className="error-text">{apiError}</p>}
        </div>
        <div className="topbar-actions">
          <label className="search-wrap">
            <input
              type="search"
              value={dashboardSearch}
              onChange={(event) => setDashboardSearch(event.target.value)}
              placeholder="Search people, leave IDs, departments..."
              aria-label="Search dashboard"
            />
          </label>
          <select className="range-select" value={dateRange} onChange={(event) => setDateRange(event.target.value)} aria-label="Date range">
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
          </select>
          <button type="button" className="icon-btn secondary" aria-label="Notifications">
            <svg className="bell-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M15 18H5l1.4-1.7c.4-.5.6-1.1.6-1.8V10a5 5 0 1 1 10 0v4.5c0 .7.2 1.3.6 1.8L19 18h-4Z" />
              <path d="M10 19a2 2 0 0 0 4 0" />
            </svg>
            <span className="notify-pill">{navNotificationCount}</span>
          </button>
          <div className="profile-chip">
            <span className="avatar-dot">{currentUser.name?.charAt(0)?.toUpperCase() || 'U'}</span>
            <span>{currentUser.name}</span>
          </div>
          <button className="secondary" onClick={handleLogout}>Logout</button>
        </div>
      </header>

      {currentUser.role === 'employee' && (
        <main className="employee-layout">
          <aside className="card sidebar-card">
            <h2>Employee</h2>
            <nav className="side-nav">
              <button className={employeeView === 'dashboard' ? 'menu-btn active-menu' : 'menu-btn'} onClick={() => setEmployeeView('dashboard')}>Dashboard</button>
              <button className={employeeView === 'apply' ? 'menu-btn active-menu' : 'menu-btn'} onClick={() => setEmployeeView('apply')}>Apply Leave</button>
              <button className={employeeView === 'myLeaves' ? 'menu-btn active-menu' : 'menu-btn'} onClick={() => setEmployeeView('myLeaves')}>My Leaves</button>
              <button className={employeeView === 'leaveBalance' ? 'menu-btn active-menu' : 'menu-btn'} onClick={() => setEmployeeView('leaveBalance')}>Leave Balance</button>
              <button className={employeeView === 'holidayCalendar' ? 'menu-btn active-menu' : 'menu-btn'} onClick={() => setEmployeeView('holidayCalendar')}>Holiday Calendar</button>
            </nav>
          </aside>

          <section className="grid single-col employee-content">
            {unreadEmployeeNotifications.length > 0 && (
              <section className="card notice-card">
                <div className="card-head">
                  <h2>Updates</h2>
                  <button type="button" className="secondary" onClick={() => markAllNotificationsRead(currentUser.id)}>Mark all read</button>
                </div>
                <div className="notice-list">
                  {unreadEmployeeNotifications.map((item) => (
                    <div key={item.id} className={`notice-item ${item.status === 'Approved' ? 'notice-approved' : 'notice-rejected'}`}>
                      <p>{item.message}</p>
                      <button type="button" className="secondary" onClick={() => markNotificationRead(item.id)}>Dismiss</button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {employeeView === 'dashboard' && (
              <>
                <section className="card">
                  <div className="card-head">
                    <h2>Leave Balance Summary</h2>
                    <button type="button" className="secondary" onClick={() => { setEditingLeaveId(null); setNewLeave({ type: leaveTypes[0] || '', startDate: '', endDate: '', reason: '' }); setEmployeeView('apply') }}>Apply Leave</button>
                  </div>
                  <div className="pie-layout">
                    <div className="pie-chart-wrap">
                      <div className="pie-chart" style={pieChartStyle} />
                      <p className="pie-caption">Approved leave split</p>
                    </div>
                    <div className="pie-legend">
                      {pieUsage.map((item) => (
                        <div key={item.type} className="legend-row">
                          <span className="legend-dot" style={{ backgroundColor: leaveTypeColors[item.type] || '#0d4076' }} />
                          <p>{item.type}: <strong>{item.used} days</strong></p>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="summary-inline">
                    <p className="stat-line">Total Balance: <strong>{totalBalanceDays} days</strong></p>
                    <p className="stat-line">Used (Approved): <strong>{approvedEmployeeDays} days</strong></p>
                    <p className="stat-line">Remaining: <strong>{remainingEmployeeDays} days</strong></p>
                  </div>
                </section>

                <section className="card">
                  <h2>Upcoming Holidays</h2>
                  <div className="table-wrap">
                    <table>
                      <thead><tr><th>Date</th><th>Holiday</th><th>Type</th></tr></thead>
                      <tbody>{upcomingHolidays.map((holiday) => <tr key={holiday.id}><td>{holiday.date}</td><td>{holiday.name}</td><td>{holiday.kind}</td></tr>)}</tbody>
                    </table>
                  </div>
                </section>

                <section className="card">
                  <h2>Recent Leave Activity</h2>
                  <div className="table-wrap">
                    <table>
                      <thead><tr><th>Type</th><th>Dates</th><th>Status</th><th>Submitted</th></tr></thead>
                      <tbody>{recentActivity.map((leave) => <tr key={leave.id}><td>{leave.type}</td><td>{leave.startDate} to {leave.endDate}</td><td>{renderStatusBadge(leave.status)}</td><td>{leave.submittedOn}</td></tr>)}</tbody>
                    </table>
                  </div>
                </section>
              </>
            )}

            {employeeView === 'apply' && (
              <section className="card">
                <h2>{editingLeaveId ? 'Edit Leave Request' : 'New Leave Request'}</h2>
                <form className="form-grid" onSubmit={submitLeaveRequest}>
                  <label>
                    Type
                    <select value={newLeave.type} onChange={(event) => setNewLeave((prev) => ({ ...prev, type: event.target.value }))}>
                      {leaveTypes.map((type) => <option key={type}>{type}</option>)}
                    </select>
                  </label>
                  <label>Start Date<input type="date" value={newLeave.startDate} onChange={(event) => setNewLeave((prev) => ({ ...prev, startDate: event.target.value }))} /></label>
                  <label>End Date<input type="date" value={newLeave.endDate} onChange={(event) => setNewLeave((prev) => ({ ...prev, endDate: event.target.value }))} /></label>
                  <label>Reason<textarea rows="3" value={newLeave.reason} onChange={(event) => setNewLeave((prev) => ({ ...prev, reason: event.target.value }))} /></label>
                  <div className="inline-actions">
                    <button type="submit" disabled={!leaveTypes.length}>{editingLeaveId ? 'Update Request' : 'Submit Request'}</button>
                    {editingLeaveId && <button type="button" className="secondary" onClick={() => { setEditingLeaveId(null); setNewLeave({ type: leaveTypes[0] || '', startDate: '', endDate: '', reason: '' }) }}>Cancel Edit</button>}
                  </div>
                </form>
              </section>
            )}

            {employeeView === 'myLeaves' && (
              <section className="card">
                <div className="card-head">
                  <h2>My Leaves</h2>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => {
                      setEditingLeaveId(null)
                      setNewLeave({ type: leaveTypes[0] || '', startDate: '', endDate: '', reason: '' })
                      setEmployeeView('apply')
                    }}
                  >
                    Apply Leave
                  </button>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Type</th><th>Dates</th><th>Status</th><th>Action</th></tr></thead>
                    <tbody>{employeeLeaves.map((leave) => <tr key={leave.id}><td>{leave.type}</td><td>{leave.startDate} to {leave.endDate}</td><td>{renderStatusBadge(leave.status)}</td><td><div className="inline-actions"><button type="button" className="secondary" onClick={() => startLeaveEdit(leave)} disabled={leave.status !== 'Pending'}>Edit</button><button type="button" className="danger" onClick={() => cancelLeaveRequest(leave.id)} disabled={leave.status !== 'Pending'}>Cancel</button></div></td></tr>)}</tbody>
                  </table>
                </div>
              </section>
            )}

            {employeeView === 'leaveBalance' && (
              <section className="card">
                <h2>Leave Balance</h2>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Leave Type</th><th>Allocated</th><th>Used</th><th>Remaining</th></tr></thead>
                    <tbody>{leaveBalanceRows.map((row) => <tr key={row.type}><td>{row.type}</td><td>{row.allocated}</td><td>{row.used}</td><td>{row.remaining}</td></tr>)}</tbody>
                  </table>
                </div>
              </section>
            )}

            {employeeView === 'holidayCalendar' && (
              <>
                <section className="card">
                  <h2>Company Holidays</h2>
                  <div className="table-wrap">
                    <table>
                      <thead><tr><th>Date</th><th>Holiday</th></tr></thead>
                      <tbody>{companyHolidays.map((holiday) => <tr key={holiday.id}><td>{holiday.date}</td><td>{holiday.name}</td></tr>)}</tbody>
                    </table>
                  </div>
                </section>
                <section className="card">
                  <h2>Optional Holidays</h2>
                  <div className="table-wrap">
                    <table>
                      <thead><tr><th>Date</th><th>Holiday</th></tr></thead>
                      <tbody>{optionalHolidays.map((holiday) => <tr key={holiday.id}><td>{holiday.date}</td><td>{holiday.name}</td></tr>)}</tbody>
                    </table>
                  </div>
                </section>
              </>
            )}
          </section>
        </main>
      )}

      {currentUser.role === 'manager' && (
        <main className="employee-layout">
          <aside className="card sidebar-card">
            <h2>Manager</h2>
            <nav className="side-nav">
              <button className={managerView === 'dashboard' ? 'menu-btn active-menu' : 'menu-btn'} onClick={() => setManagerView('dashboard')}>Dashboard</button>
              <button className={managerView === 'pendingApprovals' ? 'menu-btn active-menu' : 'menu-btn'} onClick={() => setManagerView('pendingApprovals')}>Pending Approvals</button>
              <button className={managerView === 'teamLeaveCalendar' ? 'menu-btn active-menu' : 'menu-btn'} onClick={() => setManagerView('teamLeaveCalendar')}>Team Leave Calendar</button>
              <button className={managerView === 'teamMembers' ? 'menu-btn active-menu' : 'menu-btn'} onClick={() => setManagerView('teamMembers')}>Team Members</button>
            </nav>
          </aside>

          <section className="grid single-col employee-content">
            {managerView === 'dashboard' && (
              <motion.div variants={motionContainer} initial="hidden" animate="show" className="grid single-col">
                <motion.section className="card manager-hero-card" variants={motionItem}>
                  <h2>Team Command Center</h2>
                  <p className="section-subtitle">Real-time approvals, availability, workload, and risk alerts for your team.</p>
                  <div className="summary-grid manager-kpi-grid">
                    {managerKpiCards.map((card) => (
                      <div
                        key={card.title}
                        className={`summary-tile manager-kpi-card tone-${card.tone}`}
                        role="button"
                        tabIndex={0}
                        onClick={() => setManagerView(card.targetView)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') setManagerView(card.targetView)
                        }}
                      >
                        <p className="kpi-icon-line"><span>{card.icon}</span>{card.title}</p>
                        <strong>{card.value}</strong>
                        <span className="kpi-subtitle">{card.subtitle}</span>
                      </div>
                    ))}
                  </div>
                </motion.section>

                <motion.section className="manager-analytics-row manager-analytics-grid" variants={motionItem}>
                  <motion.section className="card manager-analytics-card" whileHover={{ y: -4 }}>
                    <h2>Leave Requests Trend</h2>
                    <div className="chart-box chart-box-sm">
                      <Chart options={managerAnalyticsAreaOptions} series={managerAnalyticsAreaSeries} type="area" height={220} />
                    </div>
                  </motion.section>
                  <motion.section className="card manager-analytics-card" whileHover={{ y: -4 }}>
                    <h2>Leave Usage per Employee</h2>
                    <div className="chart-box chart-box-sm">
                      <Chart options={managerAnalyticsBarOptions} series={managerAnalyticsBarSeries} type="bar" height={220} />
                    </div>
                  </motion.section>
                  <motion.section className="card manager-analytics-card" whileHover={{ y: -4 }}>
                    <h2>Approval Speed</h2>
                    <div className="chart-box chart-box-sm">
                      <Chart options={managerApprovalSpeedOptions} series={[managerApprovalSpeed]} type="radialBar" height={220} />
                    </div>
                    <p className="stat-line">Average pending age: <strong>{avgPendingAgeDays} days</strong></p>
                  </motion.section>
                </motion.section>

                <motion.section className="grid two-col manager-widget-grid" variants={motionItem}>
                  <section className="card manager-widget-card">
                    <h2>Team Availability</h2>
                    <p className="section-subtitle">Live status snapshot: available, on leave, and half day.</p>
                    <div className="team-card-grid">
                      {managerAvailabilityCards.map((item) => (
                        <div key={item.member.id} className={`team-mini-card ${item.status === 'Available' ? 'available' : item.status === 'Half Day' ? 'halfday' : 'onleave'}`}>
                          <p><strong>{item.member.name}</strong></p>
                          <p className="mini-meta">{item.member.department || 'General'}</p>
                          <span className="mini-status">{item.status}</span>
                          <p className="mini-meta">{item.activeLeave ? `${item.activeLeave.startDate} to ${item.activeLeave.endDate}` : item.upcomingLeave ? `Upcoming: ${item.upcomingLeave.startDate}` : 'No planned leave'}</p>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section className="card manager-widget-card">
                    <h2>Mini Calendar View</h2>
                    <p className="section-subtitle">Green: Available, Red: On Leave, Yellow: Optional Holiday.</p>
                    <div className="mini-calendar-grid">
                      {managerCalendarDays.map((day) => (
                        <div
                          key={day.date}
                          className={`mini-day ${day.status}`}
                          title={
                            day.status === 'leave'
                              ? `On leave: ${day.onLeaveNames.join(', ')}`
                              : day.status === 'optional'
                                ? 'Optional holiday'
                                : 'All team members available'
                          }
                        >
                          <p>{day.label}</p>
                          <strong>{day.onLeaveCount}</strong>
                          <span>{day.status === 'available' ? 'Available' : day.status === 'leave' ? 'On Leave' : 'Optional Holiday'}</span>
                        </div>
                      ))}
                    </div>
                  </section>
                </motion.section>

                <motion.section className="grid two-col manager-widget-grid" variants={motionItem}>
                  <section className="card manager-widget-card">
                    <h2>Notifications & Alerts</h2>
                    <p className="section-subtitle">Activity timeline of requests, updates, cancellations, and escalations.</p>
                    <div className="manager-timeline">
                      {managerTimeline.length === 0 && <p className="stat-line">No recent team activity.</p>}
                      {managerTimeline.map((item, index) => (
                        <div key={`${item.type}-${item.date}-${index}`} className={`timeline-item ${item.tone}`}>
                          <p className="timeline-title">{item.type}</p>
                          <p>{item.message}</p>
                          <p className="mini-meta">{item.date}</p>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section className="card manager-widget-card">
                    <h2>Team Overview</h2>
                    <p className="section-subtitle">Leave balance, history, attendance percentage, and upcoming leave.</p>
                    <div className="table-wrap">
                      <table>
                        <thead><tr><th>Name</th><th>Leave Balance</th><th>Leave History</th><th>Attendance %</th><th>Upcoming Leave</th></tr></thead>
                        <tbody>
                          {managerOverviewRows.map((row) => (
                            <tr key={row.id}>
                              <td>{row.name}</td>
                              <td>{row.leaveBalance}</td>
                              <td>{row.leaveHistoryCount}</td>
                              <td>{row.attendancePercent}%</td>
                              <td>{row.upcomingLeave}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </motion.section>
              </motion.div>
            )}

            {managerView === 'pendingApprovals' && (
              <section className="card">
                <h2>Pending Approvals</h2>
                <p className="stat-line">Pending Requests: <strong>{pendingManagerLeaves.length}</strong></p>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Employee</th><th>Type</th><th>Dates</th><th>Status</th><th>Action</th></tr></thead>
                    <tbody>
                      {pendingManagerLeaves.map((leave) => (
                        <tr key={leave.id}>
                          <td>{usersById[leave.employeeId]?.name || 'Unknown'}</td>
                          <td>{leave.type}</td>
                          <td>{leave.startDate} to {leave.endDate}</td>
                          <td>{renderStatusBadge(leave.status)}</td>
                          <td>
                            <div className="inline-actions">
                              <button type="button" className="secondary" onClick={() => setSelectedManagerLeaveId(leave.id)}>View Details</button>
                              <button onClick={() => changeLeaveStatus(leave.id, 'Approved')}>Approve</button>
                              <button className="danger" onClick={() => changeLeaveStatus(leave.id, 'Rejected')}>Reject</button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {selectedManagerLeave && (
                  <div className="detail-card">
                    <h2>Leave Details</h2>
                    <p className="stat-line"><strong>Employee:</strong> {usersById[selectedManagerLeave.employeeId]?.name || 'Unknown'}</p>
                    <p className="stat-line"><strong>Reason:</strong> {selectedManagerLeave.reason}</p>
                    <p className="stat-line"><strong>Submitted On:</strong> {selectedManagerLeave.submittedOn}</p>
                  </div>
                )}
              </section>
            )}

            {managerView === 'teamLeaveCalendar' && (
              <>
                <section className="card">
                  <h2>Team Availability</h2>
                  <div className="table-wrap">
                    <table>
                      <thead><tr><th>Team Member</th><th>Status Today</th><th>Current/Upcoming Leave</th></tr></thead>
                      <tbody>
                        {teamAvailability.map(({ member, onLeaveNow, upcomingLeave }) => (
                          <tr key={member.id}>
                            <td>{member.name}</td>
                            <td>{onLeaveNow ? <span className="status rejected">Leave</span> : <span className="status pending">Available</span>}</td>
                            <td>{onLeaveNow ? `${onLeaveNow.startDate} to ${onLeaveNow.endDate}` : upcomingLeave ? `${upcomingLeave.startDate} to ${upcomingLeave.endDate}` : 'No scheduled leave'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
                <section className="card">
                  <h2>Overlapping Leaves</h2>
                  <div className="table-wrap">
                    <table>
                      <thead><tr><th>Employee 1</th><th>Employee 2</th><th>Overlap Window</th></tr></thead>
                      <tbody>
                        {overlappingLeaves.length === 0 && <tr><td colSpan={3}>No overlapping approved leaves found.</td></tr>}
                        {overlappingLeaves.map((pair, index) => (
                          <tr key={`${pair.first.id}-${pair.second.id}-${index}`}>
                            <td>{usersById[pair.first.employeeId]?.name || 'Unknown'}</td>
                            <td>{usersById[pair.second.employeeId]?.name || 'Unknown'}</td>
                            <td>{pair.first.startDate > pair.second.startDate ? pair.first.startDate : pair.second.startDate} to {pair.first.endDate < pair.second.endDate ? pair.first.endDate : pair.second.endDate}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </>
            )}

            {managerView === 'teamMembers' && (
              <>
                <section className="card">
                  <h2>Team Members</h2>
                  <div className="table-wrap">
                    <table>
                      <thead><tr><th>Name</th><th>Department</th><th>Leave Balance</th><th>Action</th></tr></thead>
                      <tbody>
                        {managerTeamMembers.map((employee) => (
                          <tr key={employee.id}>
                            <td>{employee.name}</td>
                            <td>{employee.department}</td>
                            <td>{employee.leaveBalance}</td>
                            <td><button type="button" className="secondary" onClick={() => setSelectedTeamMemberId(employee.id)}>View History</button></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
                {selectedTeamMember && (
                  <section className="card">
                    <h2>{selectedTeamMember.name} - Leave History</h2>
                    <div className="table-wrap">
                      <table>
                        <thead><tr><th>Type</th><th>Dates</th><th>Status</th><th>Reason</th></tr></thead>
                        <tbody>{selectedTeamMemberHistory.map((leave) => <tr key={leave.id}><td>{leave.type}</td><td>{leave.startDate} to {leave.endDate}</td><td>{renderStatusBadge(leave.status)}</td><td>{leave.reason}</td></tr>)}</tbody>
                      </table>
                    </div>
                  </section>
                )}
              </>
            )}
          </section>
        </main>
      )}

      {currentUser.role === 'admin' && (
        <main className="employee-layout admin-layout">
          <aside className="card sidebar-card admin-sidebar">
            <h2>Admin</h2>
            <p className="sidebar-subtitle">Operations cockpit</p>
            <nav className="side-nav">
              <button className={adminView === 'dashboard' ? 'menu-btn active-menu' : 'menu-btn'} onClick={() => setAdminView('dashboard')}>Dashboard</button>
              <button className={adminView === 'userManagement' ? 'menu-btn active-menu' : 'menu-btn'} onClick={() => setAdminView('userManagement')}>User Management</button>
              <button className={adminView === 'allUsers' ? 'menu-btn active-menu' : 'menu-btn'} onClick={() => setAdminView('allUsers')}>All Users</button>
              <button className={adminView === 'peopleHistory' ? 'menu-btn active-menu' : 'menu-btn'} onClick={() => setAdminView('peopleHistory')}>People & History</button>
            </nav>
          </aside>

          <section className="grid single-col employee-content admin-content">
            {adminView === 'dashboard' && (
              <motion.div variants={motionContainer} initial="hidden" animate="show" className="grid single-col">
                <motion.section className="card admin-hero-card" variants={motionItem}>
                  <div className="admin-hero-head">
                    <div>
                      <h2>Workforce Intelligence</h2>
                      <p className="subtitle">Insight panel for people analytics, leave velocity, and approval health.</p>
                    </div>
                    <span className="admin-hero-chip">Today: {today}</span>
                  </div>
                  <div className="summary-grid admin-kpi-grid">
                    {adminKpiCards.map((card) => (
                      <div
                        key={card.key}
                        className={`summary-tile admin-kpi-card tone-${card.tone} ${selectedAdminInsight === card.key ? 'active-insight-card' : ''}`}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedAdminInsight(card.key)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') setSelectedAdminInsight(card.key)
                        }}
                      >
                        <p>{card.title}</p>
                        <strong>{card.value}</strong>
                        <span className={`trend-chip ${card.trendType}`}>{card.trend}</span>
                      </div>
                    ))}
                  </div>
                </motion.section>

                <motion.section className="card admin-chart-card" variants={motionItem}>
                  <h2>Insight Details</h2>
                  {selectedAdminInsight === 'employees' && (
                    <>
                      <p className="section-subtitle">Complete employee directory visible to admin.</p>
                      <div className="table-wrap">
                        <table>
                          <thead><tr><th>Name</th><th>Email</th><th>Department</th><th>Manager</th><th>Leave Balance</th></tr></thead>
                          <tbody>
                            {employees.map((employee) => (
                              <tr key={employee.id}>
                                <td>{employee.name}</td>
                                <td>{employee.email}</td>
                                <td>{employee.department || '-'}</td>
                                <td>{employee.managerId ? (usersById[employee.managerId]?.name || '-') : '-'}</td>
                                <td>{employee.leaveBalance}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                  {selectedAdminInsight === 'managers' && (
                    <>
                      <p className="section-subtitle">Manager roster with number of direct reports.</p>
                      <div className="table-wrap">
                        <table>
                          <thead><tr><th>Name</th><th>Email</th><th>Department</th><th>Team Size</th></tr></thead>
                          <tbody>
                            {managers.map((manager) => (
                              <tr key={manager.id}>
                                <td>{manager.name}</td>
                                <td>{manager.email}</td>
                                <td>{manager.department || '-'}</td>
                                <td>{employees.filter((employee) => employee.managerId === manager.id).length}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                  {selectedAdminInsight === 'leaveToday' && (
                    <>
                      <p className="section-subtitle">Approved leaves currently active today.</p>
                      <div className="table-wrap">
                        <table>
                          <thead><tr><th>Employee</th><th>Type</th><th>Dates</th><th>Status</th></tr></thead>
                          <tbody>
                            {adminLeaveTodayRows.length === 0 && <tr><td colSpan={4}>No active leave today.</td></tr>}
                            {adminLeaveTodayRows.map((leave) => (
                              <tr key={leave.id}>
                                <td>{leave.employeeName}</td>
                                <td>{leave.type}</td>
                                <td>{leave.startDate} to {leave.endDate}</td>
                                <td>{renderStatusBadge(leave.status)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                  {selectedAdminInsight === 'pending' && (
                    <>
                      <p className="section-subtitle">All pending requests across the company.</p>
                      <div className="table-wrap">
                        <table>
                          <thead><tr><th>Employee</th><th>Type</th><th>Dates</th><th>Submitted</th></tr></thead>
                          <tbody>
                            {adminPendingRows.length === 0 && <tr><td colSpan={4}>No pending approvals.</td></tr>}
                            {adminPendingRows.map((leave) => (
                              <tr key={leave.id}>
                                <td>{leave.employeeName}</td>
                                <td>{leave.type}</td>
                                <td>{leave.startDate} to {leave.endDate}</td>
                                <td>{leave.submittedOn}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                  {selectedAdminInsight === 'onLeaveEmployees' && (
                    <>
                      <p className="section-subtitle">Employees currently on leave today.</p>
                      <div className="table-wrap">
                        <table>
                          <thead><tr><th>Name</th><th>Email</th><th>Department</th><th>Manager</th></tr></thead>
                          <tbody>
                            {adminOnLeaveEmployeesRows.length === 0 && <tr><td colSpan={4}>No employees are on leave today.</td></tr>}
                            {adminOnLeaveEmployeesRows.map((employee) => (
                              <tr key={employee.id}>
                                <td>{employee.name}</td>
                                <td>{employee.email}</td>
                                <td>{employee.department || '-'}</td>
                                <td>{employee.managerId ? (usersById[employee.managerId]?.name || '-') : '-'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                  {selectedAdminInsight === 'monthRequests' && (
                    <>
                      <p className="section-subtitle">Requests submitted in current month.</p>
                      <div className="table-wrap">
                        <table>
                          <thead><tr><th>Employee</th><th>Type</th><th>Dates</th><th>Status</th><th>Submitted</th></tr></thead>
                          <tbody>
                            {adminMonthRequestsRows.length === 0 && <tr><td colSpan={5}>No leave requests this month.</td></tr>}
                            {adminMonthRequestsRows.map((leave) => (
                              <tr key={leave.id}>
                                <td>{leave.employeeName}</td>
                                <td>{leave.type}</td>
                                <td>{leave.startDate} to {leave.endDate}</td>
                                <td>{renderStatusBadge(leave.status)}</td>
                                <td>{leave.submittedOn}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </motion.section>

                <motion.section className="admin-insight-layout" variants={motionItem}>
                  <motion.section className="card admin-chart-card admin-chart-wide insight-panel" whileHover={{ y: -4 }}>
                    <h2>Monthly Leave Trends</h2>
                    <p className="section-subtitle">6-month request velocity with per-point labels and hover highlight.</p>
                    <div className="chart-box">
                      <Chart options={monthlyLeaveTrendOptions} series={monthlyLeaveTrendSeries} type="area" height="100%" />
                    </div>
                  </motion.section>

                  <div className="admin-mini-charts-grid">
                    <motion.section className="card admin-chart-card admin-mini-chart-card" whileHover={{ y: -4 }}>
                      <h2>Leave Type Distribution</h2>
                      <div className="chart-box chart-box-sm">
                        {leaveTypeDistributionSeries.length > 0 ? (
                          <Chart options={leaveTypeDistributionOptions} series={leaveTypeDistributionSeries} type="donut" height={200} />
                        ) : (
                          <p className="stat-line">No approved leave data available.</p>
                        )}
                      </div>
                    </motion.section>

                    <motion.section className="card admin-chart-card admin-mini-chart-card" whileHover={{ y: -4 }}>
                      <h2>Department-wise Leave Usage</h2>
                      <div className="chart-box chart-box-sm">
                        {departmentLeaveSeries[0].data.length > 0 ? (
                          <Chart options={departmentLeaveOptions} series={departmentLeaveSeries} type="bar" height={200} />
                        ) : (
                          <p className="stat-line">No department leave usage available.</p>
                        )}
                      </div>
                    </motion.section>

                    <motion.section className="card admin-chart-card admin-mini-chart-card" whileHover={{ y: -4 }}>
                      <h2>Approval vs Rejection Rate</h2>
                      <div className="chart-box chart-box-sm">
                        <Chart options={approvalRejectionOptions} series={approvalRejectionSeries} type="radialBar" height={200} />
                      </div>
                      <p className="stat-line">Approved: <strong>{approvedCount}</strong> | Rejected: <strong>{rejectedCount}</strong></p>
                    </motion.section>

                    <motion.section className="card admin-chart-card admin-mini-chart-card" whileHover={{ y: -4 }}>
                      <h2>Attendance vs Leave Comparison</h2>
                      <div className="chart-box chart-box-sm">
                        <Chart options={attendanceVsLeaveOptions} series={attendanceVsLeaveSeries} type="bar" height={200} />
                      </div>
                    </motion.section>
                  </div>
                </motion.section>
              </motion.div>
            )}

            {adminView === 'userManagement' && (
              <section className="card">
                <h2>{editingUserId ? 'Edit User' : 'Create User'}</h2>
                <form className="form-grid" onSubmit={saveUser}>
                  <label>Name<input type="text" value={newUser.name} onChange={(event) => setNewUser((prev) => ({ ...prev, name: event.target.value }))} /></label>
                  <label>Email<input type="email" value={newUser.email} onChange={(event) => setNewUser((prev) => ({ ...prev, email: event.target.value }))} /></label>
                  <label>Password<input type="text" value={newUser.password} onChange={(event) => setNewUser((prev) => ({ ...prev, password: event.target.value }))} /></label>
                  <label>Role<select value={newUser.role} onChange={(event) => setNewUser((prev) => ({ ...prev, role: event.target.value }))}><option value="admin">Admin</option><option value="manager">Manager</option><option value="employee">Employee</option></select></label>
                  {newUser.role === 'employee' && (
                    <>
                      <label>Assign Manager<select value={newUser.managerId} onChange={(event) => setNewUser((prev) => ({ ...prev, managerId: event.target.value }))}><option value="">Select Manager</option>{managers.map((manager) => <option key={manager.id} value={manager.id}>{manager.name}</option>)}</select></label>
                      <label>Leave Balance<input type="number" min="0" value={newUser.leaveBalance} onChange={(event) => setNewUser((prev) => ({ ...prev, leaveBalance: event.target.value }))} /></label>
                    </>
                  )}
                  <label>Department<input type="text" value={newUser.department} onChange={(event) => setNewUser((prev) => ({ ...prev, department: event.target.value }))} /></label>
                  <div className="inline-actions">
                    <button type="submit">{editingUserId ? 'Update User' : 'Create User'}</button>
                    {editingUserId && <button type="button" className="secondary" onClick={resetNewUserForm}>Cancel Edit</button>}
                  </div>
                </form>
              </section>
            )}

            {adminView === 'allUsers' && (
              <section className="card">
                <h2>All Users</h2>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Department</th><th>Manager</th><th>Action</th></tr></thead>
                    <tbody>
                      {users.map((user) => (
                        <tr key={user.id}>
                          <td>{user.name}</td>
                          <td>{user.email}</td>
                          <td>{user.role}</td>
                          <td>{user.department || '-'}</td>
                          <td>{user.managerId ? (usersById[user.managerId]?.name || '-') : '-'}</td>
                          <td>
                            <div className="inline-actions">
                              <button type="button" className="secondary" onClick={() => startUserEdit(user)}>Edit</button>
                              <button type="button" className="danger" disabled={currentUser?.id === user.id} onClick={() => deleteUser(user.id)}>Delete</button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {adminView === 'peopleHistory' && (
              <>
                <section className="card">
                  <h2>Company People</h2>
                  <p className="section-subtitle">View every person and open their complete leave history.</p>
                  <div className="table-wrap">
                    <table>
                      <thead><tr><th>Name</th><th>Role</th><th>Department</th><th>Manager</th><th>Total Requests</th><th>Pending</th><th>Approved</th><th>Action</th></tr></thead>
                      <tbody>
                        {companyPeople.map((person) => {
                          const personLeaves = leaves.filter((leave) => leave.employeeId === person.id)
                          const pendingCount = personLeaves.filter((leave) => leave.status === 'Pending').length
                          const approvedCountForPerson = personLeaves.filter((leave) => leave.status === 'Approved').length
                          return (
                            <tr key={person.id}>
                              <td>{person.name}</td>
                              <td>{person.role}</td>
                              <td>{person.department || '-'}</td>
                              <td>{person.managerId ? (usersById[person.managerId]?.name || '-') : '-'}</td>
                              <td>{personLeaves.length}</td>
                              <td>{pendingCount}</td>
                              <td>{approvedCountForPerson}</td>
                              <td>
                                <button type="button" className="secondary" onClick={() => setSelectedCompanyPersonId(person.id)}>View History</button>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>

                {selectedCompanyPerson && (
                  <section className="card">
                    <h2>{selectedCompanyPerson.name} - Leave History</h2>
                    <p className="section-subtitle">{selectedCompanyPerson.role} | {selectedCompanyPerson.department || 'General'}</p>
                    <div className="table-wrap">
                      <table>
                        <thead><tr><th>Type</th><th>Dates</th><th>Status</th><th>Reason</th><th>Submitted On</th></tr></thead>
                        <tbody>
                          {selectedCompanyPersonLeaves.length === 0 && (
                            <tr>
                              <td colSpan={5}>No leave history available for this person.</td>
                            </tr>
                          )}
                          {selectedCompanyPersonLeaves.map((leave) => (
                            <tr key={leave.id}>
                              <td>{leave.type}</td>
                              <td>{leave.startDate} to {leave.endDate}</td>
                              <td>{renderStatusBadge(leave.status)}</td>
                              <td>{leave.reason}</td>
                              <td>{leave.submittedOn}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}
              </>
            )}
          </section>
        </main>
      )}
    </div>
  )
}

export default App
