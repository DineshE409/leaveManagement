const express = require('express')
const cors = require('cors')
const dotenv = require('dotenv')
const mongoose = require('mongoose')
const session = require('express-session')

dotenv.config()

const app = express()
const PORT = Number(process.env.PORT || 5050)
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/leave_management'
const SESSION_SECRET = process.env.SESSION_SECRET || 'change-me-in-production'
const SESSION_MAX_AGE_MS = Number(process.env.SESSION_MAX_AGE_MS || 1000 * 60 * 60 * 12)

app.use(cors({ origin: ['http://localhost:3030'], credentials: true }))
app.use(express.json())
app.use(
  session({
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: false,
      maxAge: SESSION_MAX_AGE_MS,
    },
  }),
)

const userSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, index: true },
    password: { type: String, required: true },
    role: { type: String, enum: ['admin', 'manager', 'employee'], required: true },
    department: { type: String, default: 'General' },
    managerId: { type: String, default: '' },
    leaveBalance: { type: Number, default: 0 },
  },
  { versionKey: false },
)

const leaveSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    employeeId: { type: String, required: true, index: true },
    type: { type: String, required: true },
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },
    reason: { type: String, default: '' },
    status: { type: String, enum: ['Pending', 'Approved', 'Rejected', 'Cancelled'], default: 'Pending' },
    submittedOn: { type: String, required: true },
  },
  { versionKey: false },
)

const leaveTypeSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    type: { type: String, required: true, unique: true },
    maxLimit: { type: Number, required: true },
    color: { type: String, required: true },
  },
  { versionKey: false },
)

const holidaySchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    date: { type: String, required: true },
    name: { type: String, required: true },
    kind: { type: String, enum: ['Company Holiday', 'Optional Holiday'], required: true },
    region: { type: String, default: 'All' },
  },
  { versionKey: false },
)

const notificationSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    employeeId: { type: String, required: true, index: true },
    leaveId: { type: String, required: true },
    status: { type: String, enum: ['Approved', 'Rejected'], required: true },
    message: { type: String, required: true },
    createdOn: { type: String, required: true },
    read: { type: Boolean, default: false },
  },
  { versionKey: false },
)

const User = mongoose.model('User', userSchema)
const Leave = mongoose.model('Leave', leaveSchema)
const LeaveType = mongoose.model('LeaveType', leaveTypeSchema)
const Holiday = mongoose.model('Holiday', holidaySchema)
const Notification = mongoose.model('Notification', notificationSchema)

const seedUsers = [
  { id: 'u-001', name: 'HR Admin', email: 'admin@company.com', password: 'admin123', role: 'admin', department: 'HR', managerId: '', leaveBalance: 0 },
  { id: 'u-002', name: 'Priya Nair', email: 'priya.manager@company.com', password: 'manager123', role: 'manager', department: 'Engineering', managerId: '', leaveBalance: 0 },
  { id: 'u-003', name: 'Amit Verma', email: 'amit.manager@company.com', password: 'manager123', role: 'manager', department: 'Operations', managerId: '', leaveBalance: 0 },
  { id: 'u-004', name: 'Ravi Kumar', email: 'ravi.employee@company.com', password: 'employee123', role: 'employee', department: 'Engineering', managerId: 'u-002', leaveBalance: 15 },
  { id: 'u-005', name: 'Neha Singh', email: 'neha.employee@company.com', password: 'employee123', role: 'employee', department: 'Operations', managerId: 'u-003', leaveBalance: 12 },
]

const defaultAdminUser = {
  id: 'u-001',
  name: 'HR Admin',
  email: 'admin@company.com',
  password: 'admin123',
  role: 'admin',
  department: 'HR',
  managerId: '',
  leaveBalance: 0,
}

const seedLeaves = [
  { id: 'l-001', employeeId: 'u-004', type: 'Casual Leave', startDate: '2026-02-26', endDate: '2026-02-27', reason: 'Family function', status: 'Pending', submittedOn: '2026-02-20' },
  { id: 'l-002', employeeId: 'u-005', type: 'Sick Leave', startDate: '2026-02-18', endDate: '2026-02-18', reason: 'Fever', status: 'Approved', submittedOn: '2026-02-17' },
]

const seedLeaveTypes = [
  { id: 'lt-001', type: 'Casual Leave', maxLimit: 6, color: '#0d4076' },
  { id: 'lt-002', type: 'Sick Leave', maxLimit: 6, color: '#ca2e32' },
  { id: 'lt-003', type: 'Earned Leave', maxLimit: 8, color: '#0a315a' },
]

const seedHolidays = [
  { id: 'h-001', date: '2026-03-08', name: 'Holi', kind: 'Company Holiday', region: 'All' },
  { id: 'h-002', date: '2026-03-30', name: 'Ram Navami', kind: 'Optional Holiday', region: 'All' },
  { id: 'h-003', date: '2026-04-14', name: 'Ambedkar Jayanti', kind: 'Company Holiday', region: 'All' },
  { id: 'h-004', date: '2026-05-01', name: 'Labour Day', kind: 'Company Holiday', region: 'All' },
]

function createId(prefix) {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

function getLeaveDays(startDate, endDate) {
  const start = new Date(startDate)
  const end = new Date(endDate)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return 0
  }
  return Math.floor((end - start) / (24 * 60 * 60 * 1000)) + 1
}

async function seedDataIfNeeded() {
  const [userCount, leaveCount, leaveTypeCount, holidayCount] = await Promise.all([
    User.countDocuments(),
    Leave.countDocuments(),
    LeaveType.countDocuments(),
    Holiday.countDocuments(),
  ])

  if (userCount === 0) await User.insertMany(seedUsers)
  if (leaveCount === 0) await Leave.insertMany(seedLeaves)
  if (leaveTypeCount === 0) await LeaveType.insertMany(seedLeaveTypes)
  if (holidayCount === 0) await Holiday.insertMany(seedHolidays)

  // Always ensure a default admin user exists with known credentials.
  await User.updateOne(
    { email: defaultAdminUser.email },
    { $set: defaultAdminUser },
    { upsert: true },
  )
}

async function getBootstrapPayload() {
  const [users, leaves, leaveTypes, holidays, notifications] = await Promise.all([
    User.find({}).sort({ id: 1 }).lean(),
    Leave.find({}).sort({ submittedOn: -1 }).lean(),
    LeaveType.find({}).sort({ id: 1 }).lean(),
    Holiday.find({}).sort({ date: 1 }).lean(),
    Notification.find({}).sort({ createdOn: -1 }).lean(),
  ])

  return { users, leaves, leaveTypes, holidays, notifications }
}

async function authenticate(req, res, next) {
  const sessionUserId = String(req.session?.userId || '')
  if (!sessionUserId) {
    return res.status(401).json({ message: 'Authentication required.' })
  }

  try {
    const user = await User.findOne({ id: sessionUserId }).lean()
    if (!user) {
      req.session.destroy(() => {})
      return res.status(401).json({ message: 'Invalid session.' })
    }
    req.authUser = user
    return next()
  } catch (_error) {
    return res.status(401).json({ message: 'Invalid session.' })
  }
}

function authorizeRoles(...roles) {
  return (req, res, next) => {
    if (!req.authUser) return res.status(401).json({ message: 'Authentication required.' })
    if (!roles.includes(req.authUser.role)) return res.status(403).json({ message: 'Forbidden.' })
    return next()
  }
}

function isAdmin(user) {
  return user?.role === 'admin'
}

function isManager(user) {
  return user?.role === 'manager'
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true })
})

app.get('/api/bootstrap', authenticate, async (_req, res) => {
  const payload = await getBootstrapPayload()
  res.json(payload)
})

app.post('/api/auth/login', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase()
  const password = String(req.body?.password || '')
  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required.' })
  }

  const user = await User.findOne({ email, password }).lean()
  if (!user) {
    return res.status(401).json({ message: 'Invalid credentials.' })
  }

  req.session.userId = user.id
  return res.json({ user })
})

app.get('/api/auth/me', authenticate, async (req, res) => {
  res.json({ user: req.authUser })
})

app.post('/api/auth/logout', authenticate, async (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      return res.status(500).json({ message: 'Failed to logout.' })
    }
    res.clearCookie('connect.sid')
    return res.json({ ok: true })
  })
})

app.get('/api/users', authenticate, authorizeRoles('admin'), async (_req, res) => {
  const users = await User.find({}).sort({ id: 1 }).lean()
  res.json(users)
})

app.post('/api/users', authenticate, authorizeRoles('admin'), async (req, res) => {
  const { name, email, password, role, department, managerId, leaveBalance } = req.body || {}
  const normalizedEmail = String(email || '').trim().toLowerCase()
  if (!name || !normalizedEmail || !password || !role) {
    return res.status(400).json({ message: 'Missing required user fields.' })
  }

  const duplicate = await User.exists({ email: normalizedEmail })
  if (duplicate) {
    return res.status(409).json({ message: 'Email already exists.' })
  }

  const user = await User.create({
    id: createId('u'),
    name: String(name).trim(),
    email: normalizedEmail,
    password: String(password),
    role,
    department: department || 'General',
    managerId: role === 'employee' ? managerId || '' : '',
    leaveBalance: role === 'employee' ? Number(leaveBalance) || 0 : 0,
  })

  res.status(201).json(user.toObject())
})

app.put('/api/users/:id', authenticate, authorizeRoles('admin'), async (req, res) => {
  const userId = req.params.id
  const current = await User.findOne({ id: userId })
  if (!current) return res.status(404).json({ message: 'User not found.' })

  const { name, email, password, role, department, managerId, leaveBalance } = req.body || {}
  const normalizedEmail = String(email || current.email).trim().toLowerCase()
  const duplicate = await User.exists({ email: normalizedEmail, id: { $ne: userId } })
  if (duplicate) {
    return res.status(409).json({ message: 'Email already exists.' })
  }

  current.name = String(name || current.name).trim()
  current.email = normalizedEmail
  current.password = String(password || current.password)
  current.role = role || current.role
  current.department = department || current.department
  current.managerId = current.role === 'employee' ? managerId || '' : ''
  current.leaveBalance = current.role === 'employee' ? Number(leaveBalance) || 0 : 0
  await current.save()

  res.json(current.toObject())
})

app.delete('/api/users/:id', authenticate, authorizeRoles('admin'), async (req, res) => {
  const userId = req.params.id
  const target = await User.findOne({ id: userId })
  if (!target) return res.status(404).json({ message: 'User not found.' })

  await User.deleteOne({ id: userId })

  if (target.role === 'employee') {
    await Leave.deleteMany({ employeeId: userId })
    await Notification.deleteMany({ employeeId: userId })
  }

  if (target.role === 'manager') {
    await User.updateMany({ managerId: userId }, { $set: { managerId: '' } })
  }

  res.json({ ok: true })
})

app.get('/api/leaves', authenticate, async (req, res) => {
  let filter = {}
  if (req.authUser.role === 'employee') {
    filter = { employeeId: req.authUser.id }
  } else if (req.authUser.role === 'manager') {
    const teamMembers = await User.find({ managerId: req.authUser.id }, { id: 1 }).lean()
    const teamMemberIds = teamMembers.map((member) => member.id)
    filter = { employeeId: { $in: teamMemberIds } }
  }
  const leaves = await Leave.find(filter).sort({ submittedOn: -1 }).lean()
  res.json(leaves)
})

app.post('/api/leaves', authenticate, async (req, res) => {
  const { employeeId, type, startDate, endDate, reason } = req.body || {}
  if (!employeeId || !type || !startDate || !endDate) {
    return res.status(400).json({ message: 'Missing required leave fields.' })
  }
  if (new Date(endDate) < new Date(startDate)) {
    return res.status(400).json({ message: 'End date must be on or after start date.' })
  }
  if (req.authUser.role === 'employee' && employeeId !== req.authUser.id) {
    return res.status(403).json({ message: 'Employees can only create their own leave requests.' })
  }
  if (isManager(req.authUser) && employeeId !== req.authUser.id) {
    const teamMember = await User.findOne({ id: employeeId, managerId: req.authUser.id }).lean()
    if (!teamMember) return res.status(403).json({ message: 'Managers can only create leave for their team.' })
  }

  const leave = await Leave.create({
    id: createId('l'),
    employeeId,
    type,
    startDate,
    endDate,
    reason: String(reason || '').trim(),
    status: 'Pending',
    submittedOn: new Date().toISOString().slice(0, 10),
  })

  res.status(201).json(leave.toObject())
})

app.put('/api/leaves/:id', authenticate, async (req, res) => {
  const leaveId = req.params.id
  const current = await Leave.findOne({ id: leaveId })
  if (!current) return res.status(404).json({ message: 'Leave not found.' })
  if (req.authUser.role === 'employee' && current.employeeId !== req.authUser.id) {
    return res.status(403).json({ message: 'Employees can only edit their own leave requests.' })
  }
  if (isManager(req.authUser) && current.employeeId !== req.authUser.id) {
    const teamMember = await User.findOne({ id: current.employeeId, managerId: req.authUser.id }).lean()
    if (!teamMember) return res.status(403).json({ message: 'Managers can only edit leave for their team.' })
  }

  const { type, startDate, endDate, reason } = req.body || {}
  if (!type || !startDate || !endDate) {
    return res.status(400).json({ message: 'Missing required leave fields.' })
  }
  if (new Date(endDate) < new Date(startDate)) {
    return res.status(400).json({ message: 'End date must be on or after start date.' })
  }

  current.type = type
  current.startDate = startDate
  current.endDate = endDate
  current.reason = String(reason || '').trim()
  current.status = 'Pending'
  current.submittedOn = new Date().toISOString().slice(0, 10)
  await current.save()

  res.json(current.toObject())
})

app.put('/api/leaves/:id/cancel', authenticate, async (req, res) => {
  const leaveId = req.params.id
  const current = await Leave.findOne({ id: leaveId })
  if (!current) return res.status(404).json({ message: 'Leave not found.' })
  if (req.authUser.role === 'employee' && current.employeeId !== req.authUser.id) {
    return res.status(403).json({ message: 'Employees can only cancel their own leave requests.' })
  }
  if (isManager(req.authUser) && current.employeeId !== req.authUser.id) {
    const teamMember = await User.findOne({ id: current.employeeId, managerId: req.authUser.id }).lean()
    if (!teamMember) return res.status(403).json({ message: 'Managers can only cancel leave for their team.' })
  }
  if (current.status !== 'Pending') return res.status(400).json({ message: 'Only pending leave can be cancelled.' })

  current.status = 'Cancelled'
  await current.save()
  res.json(current.toObject())
})

app.put('/api/leaves/:id/status', authenticate, authorizeRoles('admin', 'manager'), async (req, res) => {
  const leaveId = req.params.id
  const status = String(req.body?.status || '')
  if (!['Approved', 'Rejected', 'Pending'].includes(status)) {
    return res.status(400).json({ message: 'Invalid status.' })
  }

  const leave = await Leave.findOne({ id: leaveId })
  if (!leave) return res.status(404).json({ message: 'Leave not found.' })
  if (isManager(req.authUser)) {
    const teamMember = await User.findOne({ id: leave.employeeId, managerId: req.authUser.id }).lean()
    if (!teamMember) return res.status(403).json({ message: 'Managers can only update leave status for their team.' })
  }
  if (leave.status === status) return res.json({ leave: leave.toObject(), updatedUser: null, notification: null })

  const leaveDays = getLeaveDays(leave.startDate, leave.endDate)
  const wasApproved = leave.status === 'Approved'
  const willBeApproved = status === 'Approved'
  let updatedUser = null

  if (!wasApproved && willBeApproved) {
    updatedUser = await User.findOneAndUpdate(
      { id: leave.employeeId },
      { $inc: { leaveBalance: -leaveDays } },
      { new: true },
    )
    if (updatedUser && updatedUser.leaveBalance < 0) {
      updatedUser.leaveBalance = 0
      await updatedUser.save()
    }
  }

  if (wasApproved && !willBeApproved) {
    updatedUser = await User.findOneAndUpdate(
      { id: leave.employeeId },
      { $inc: { leaveBalance: leaveDays } },
      { new: true },
    )
  }

  leave.status = status
  await leave.save()

  let notification = null
  if (status === 'Approved' || status === 'Rejected') {
    notification = await Notification.create({
      id: createId('n'),
      employeeId: leave.employeeId,
      leaveId: leave.id,
      status,
      message: `Your ${leave.type} request (${leave.startDate} to ${leave.endDate}) was ${status.toLowerCase()}.`,
      createdOn: new Date().toISOString(),
      read: false,
    })
  }

  res.json({
    leave: leave.toObject(),
    updatedUser: updatedUser ? updatedUser.toObject() : null,
    notification: notification ? notification.toObject() : null,
  })
})

app.get('/api/leave-types', authenticate, async (_req, res) => {
  const leaveTypes = await LeaveType.find({}).sort({ id: 1 }).lean()
  res.json(leaveTypes)
})

app.get('/api/holidays', authenticate, async (_req, res) => {
  const holidays = await Holiday.find({}).sort({ date: 1 }).lean()
  res.json(holidays)
})

app.get('/api/notifications', authenticate, async (req, res) => {
  const requestedEmployeeId = String(req.query.employeeId || '')
  let filter = {}

  if (isAdmin(req.authUser)) {
    filter = requestedEmployeeId ? { employeeId: requestedEmployeeId } : {}
  } else if (isManager(req.authUser)) {
    if (!requestedEmployeeId) {
      const teamMembers = await User.find({ managerId: req.authUser.id }, { id: 1 }).lean()
      filter = { employeeId: { $in: teamMembers.map((member) => member.id) } }
    } else {
      const teamMember = await User.findOne({ id: requestedEmployeeId, managerId: req.authUser.id }).lean()
      if (!teamMember) return res.status(403).json({ message: 'Managers can only view team notifications.' })
      filter = { employeeId: requestedEmployeeId }
    }
  } else {
    const employeeId = requestedEmployeeId || req.authUser.id
    if (employeeId !== req.authUser.id) return res.status(403).json({ message: 'Employees can only view their own notifications.' })
    filter = { employeeId }
  }

  const notifications = await Notification.find(filter).sort({ createdOn: -1 }).lean()
  res.json(notifications)
})

app.put('/api/notifications/:id/read', authenticate, async (req, res) => {
  const current = await Notification.findOne({ id: req.params.id }).lean()
  if (!current) return res.status(404).json({ message: 'Notification not found.' })
  if (isManager(req.authUser)) {
    const teamMember = await User.findOne({ id: current.employeeId, managerId: req.authUser.id }).lean()
    if (!teamMember) return res.status(403).json({ message: 'Managers can only update team notifications.' })
  }
  if (req.authUser.role === 'employee' && current.employeeId !== req.authUser.id) {
    return res.status(403).json({ message: 'Employees can only update their own notifications.' })
  }

  const notification = await Notification.findOneAndUpdate(
    { id: req.params.id },
    { $set: { read: true } },
    { new: true },
  )
  if (!notification) return res.status(404).json({ message: 'Notification not found.' })
  res.json(notification.toObject())
})

app.put('/api/notifications/employee/:employeeId/read-all', authenticate, async (req, res) => {
  const { employeeId } = req.params
  if (isManager(req.authUser)) {
    const teamMember = await User.findOne({ id: employeeId, managerId: req.authUser.id }).lean()
    if (!teamMember) return res.status(403).json({ message: 'Managers can only update team notifications.' })
  }
  if (req.authUser.role === 'employee' && req.authUser.id !== employeeId) {
    return res.status(403).json({ message: 'Employees can only update their own notifications.' })
  }
  await Notification.updateMany({ employeeId, read: false }, { $set: { read: true } })
  const notifications = await Notification.find({ employeeId }).sort({ createdOn: -1 }).lean()
  res.json(notifications)
})

async function startServer() {
  try {
    await mongoose.connect(MONGO_URI)
    await seedDataIfNeeded()
    app.listen(PORT, () => {
      console.log(`Backend running on http://localhost:${PORT}`)
    })
  } catch (error) {
    console.error('Failed to start backend:', error)
    process.exit(1)
  }
}

startServer()
