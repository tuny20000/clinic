const express = require('express');
const bodyParser = require('body-parser');
const { Sequelize, DataTypes } = require('sequelize');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const SECRET_KEY = "your_secret_key"; // ควรเก็บใน .env จริงๆ
const path = require('path');
const multer = require('multer');
const fs = require('fs');
const app = express();
const port = 3000;

// ===================== Middleware =====================
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
// Serve static files from public directory
app.use(express.static(path.join(__dirname, 'public')));
// ===================== Multer (Upload) =====================
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, 'public', 'uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, 'user-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) return cb(null, true);
    cb(new Error('Only image files are allowed!'));
  }
});

// ===================== Database =====================
const sequelize = new Sequelize('clinic', 'root', '', {
  host: 'localhost',
  dialect: 'mysql',
  logging: false,
});

// ===================== Models =====================
const User = sequelize.define('User', {
  id: { 
    type: DataTypes.INTEGER, 
    primaryKey: true, 
    autoIncrement: true 
  },
  username: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true
  },
  email: { 
    type: DataTypes.STRING, 
    allowNull: false, 
    unique: true 
  },
  password: { 
    type: DataTypes.STRING, 
    allowNull: false 
  },
  fullname: { 
    type: DataTypes.STRING,
    allowNull: true,
    field: 'fullname' // Match the actual DB column name
  },
  role: { 
    type: DataTypes.ENUM('admin', 'doctor', 'patient'), 
    allowNull: false,
    defaultValue: 'patient'
  },
  specialization: { 
    type: DataTypes.STRING, 
    allowNull: true 
  },
  contact: { 
    type: DataTypes.STRING, 
    allowNull: true 
  },
  license_number: {
    type: DataTypes.STRING,
    allowNull: true
  },
  is_approved: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  profile_image: { 
    type: DataTypes.STRING, 
    allowNull: true,
    defaultValue: '/uploads/default-avatar.png'
  }
}, {
  tableName: 'users',
  timestamps: true,
  createdAt: 'creationdate',
  updatedAt: 'updationdate'
});

const Appointment = sequelize.define('Appointment', {
  id: { 
    type: DataTypes.INTEGER, 
    primaryKey: true, 
    autoIncrement: true 
  },
  patientId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'patient_id'   // map to actual column name in database
  },
  doctorId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'doctor_id'    // map to actual column name in database
  },
  appointmentDate: {
    type: DataTypes.DATEONLY,
    allowNull: false,
    field: 'appointmentdate'
  },
  appointmentTime: {
    type: DataTypes.TIME,
    allowNull: false,
    field: 'appointmenttime'
  },
  symptoms: { 
    type: DataTypes.TEXT, 
    allowNull: true 
  },
  status: { 
    type: DataTypes.ENUM('scheduled', 'completed', 'cancelled'), 
    defaultValue: 'scheduled' 
  },
  isApproved: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
    field: 'is_approved'
  },
  notes: { 
    type: DataTypes.TEXT, 
    allowNull: true 
  }
}, {
  tableName: 'appointments',
  timestamps: false
});

// Define relationships
User.hasMany(Appointment, { 
  as: 'appointmentsAsPatient', 
  foreignKey: 'patientId',
  sourceKey: 'id'
});

User.hasMany(Appointment, { 
  as: 'appointmentsAsDoctor', 
  foreignKey: 'doctorId',
  sourceKey: 'id'
});

Appointment.belongsTo(User, { 
  as: 'patient', 
  foreignKey: 'patientId',
  targetKey: 'id'
});

Appointment.belongsTo(User, { 
  as: 'doctor', 
  foreignKey: 'doctorId',
  targetKey: 'id'
});

// Sync database
sequelize.sync({ force: false })
  .then(() => console.log('✅ Database synced'))
  .catch(err => console.error('❌ Database sync error:', err));

// ===================== Routes =====================

// หน้าแรก -> index.html
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// 🔑 Login
app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    const user = await User.findOne({ where: { username } });
    if (!user) return res.status(401).json({ message: 'Invalid username' });

    const valid = await bcrypt.compare(password, user.password || '');
    if (!valid) return res.status(401).json({ message: 'Invalid password' });

    // สร้าง JWT token
    const token = jwt.sign(
      { id: user.id, role: user.role },
      SECRET_KEY,
      { expiresIn: "1h" }
    );

    res.json({
      message: 'Login success',
      token,
      role: user.role,
      fullname: user.fullname
    });
  } catch (err) {
    console.error('❌ Login error:', err);
    res.status(500).json({ message: 'Login error', error: String(err.message || err) });
  }
});


// ===================== Appointments API =====================

// Get all appointments with related data
app.get('/api/appointments', async (req, res) => {
  try {
    const appointments = await Appointment.findAll({
      include: [
        { 
          model: User, 
          as: 'patient',
          attributes: ['id', 'fullname', 'email', 'contact'],
          required: false // Use LEFT JOIN to include appointments even if patient is not found
        },
        { 
          model: User, 
          as: 'doctor',
          attributes: ['id', 'fullname', 'email', 'specialization'],
          required: false // Use LEFT JOIN to include appointments even if doctor is not found
        }
      ],
      order: [
        ['appointmentDate', 'DESC'],
        ['appointmentTime', 'ASC']
      ]
    });

    // Format the response to ensure consistent field names
    const formattedAppointments = appointments.map(appointment => ({
      id: appointment.id,
      patientId: appointment.patientId,
      doctorId: appointment.doctorId,
      appointmentDate: appointment.appointmentDate,
      appointmentTime: appointment.appointmentTime,
      symptoms: appointment.symptoms,
      status: appointment.status,
      isApproved: appointment.isApproved,
      notes: appointment.notes,
      patient: appointment.patient ? {
        id: appointment.patient.id,
        fullname: appointment.patient.fullname || 'N/A',
        email: appointment.patient.email,
        contact: appointment.patient.contact
      } : { id: appointment.patientId, fullname: 'Unknown Patient' },
      doctor: appointment.doctor ? {
        id: appointment.doctor.id,
        fullname: appointment.doctor.fullname || 'N/A',
        email: appointment.doctor.email,
        specialization: appointment.doctor.specialization
      } : { id: appointment.doctorId, fullname: 'Unknown Doctor' }
    }));

    res.json(formattedAppointments);
  } catch (err) {
    console.error('Error fetching appointments:', err);
    res.status(500).json({ message: 'Error fetching appointments', error: err.message });
  }
});

// Get single appointment
app.get('/api/appointments/:id', async (req, res) => {
  try {
    const appointment = await Appointment.findByPk(req.params.id, {
      include: [
        { model: User, as: 'patient', attributes: ['id', 'fullname'] },
        { model: User, as: 'doctor', attributes: ['id', 'fullname', 'specialization'] }
      ]
    });
    if (!appointment) return res.status(404).json({ message: 'Appointment not found' });
    res.json(appointment);
  } catch (err) {
    console.error('Error fetching appointment:', err);
    res.status(500).json({ message: 'Error fetching appointment', error: err.message });
  }
});

// Create appointment
app.post('/api/appointments', async (req, res) => {
  try {
    // Handle both snake_case and camelCase input
    const { 
      patientId, patient_id,
      doctorId, doctor_id,
      appointmentDate, appointmentdate,
      appointmentTime, appointmenttime,
      symptoms 
    } = req.body;

    // Use snake_case if camelCase is not provided
    const patientIdToUse = patientId || patient_id;
    const doctorIdToUse = doctorId || doctor_id;
    const appointmentDateToUse = appointmentDate || appointmentdate;
    const appointmentTimeToUse = appointmentTime || appointmenttime;

    // Validate required fields
    if (!patientIdToUse || !doctorIdToUse || !appointmentDateToUse || !appointmentTimeToUse) {
      return res.status(400).json({ 
        message: 'Missing required fields',
        required: ['patientId', 'doctorId', 'appointmentDate', 'appointmentTime']
      });
    }

    // Validate patient exists and has role 'patient'
    const patient = await User.findOne({ 
      where: { 
        id: patientIdToUse, 
        role: 'patient' 
      } 
    });
    if (!patient) return res.status(400).json({ message: 'Invalid patientId' });

    // Validate doctor exists and has role 'doctor'
    const doctor = await User.findOne({ 
      where: { 
        id: doctorIdToUse, 
        role: 'doctor' 
      } 
    });
    if (!doctor) return res.status(400).json({ message: 'Invalid doctorId' });

    const appointment = await Appointment.create({
      patientId: patientIdToUse,
      doctorId: doctorIdToUse,
      appointmentDate: appointmentDateToUse,
      appointmentTime: appointmentTimeToUse,
      symptoms,
      status: 'scheduled',
      isApproved: false
    });

    res.status(201).json(appointment);
  } catch (err) {
    console.error('Error creating appointment:', err);
    res.status(500).json({ message: 'Error creating appointment', error: err.message });
  }
});

// Update appointment
app.put('/api/appointments/:id', async (req, res) => {
  try {
    const { 
      patientId, patient_id,
      doctorId, doctor_id,
      appointmentDate, appointmentdate,
      appointmentTime, appointmenttime,
      symptoms, status, isApproved, notes 
    } = req.body;

    const appointment = await Appointment.findByPk(req.params.id, {
      include: [
        { model: User, as: 'patient', required: false },
        { model: User, as: 'doctor', required: false }
      ]
    });
    
    if (!appointment) return res.status(404).json({ message: 'Appointment not found' });

    // Validate patient and doctor if their IDs are being updated
    if (patientId || patient_id) {
      const patientIdToCheck = patientId || patient_id;
      const patient = await User.findOne({ 
        where: { 
          id: patientIdToCheck, 
          role: 'patient' 
        } 
      });
      if (!patient) return res.status(400).json({ message: 'Invalid patientId' });
    }

    if (doctorId || doctor_id) {
      const doctorIdToCheck = doctorId || doctor_id;
      const doctor = await User.findOne({ 
        where: { 
          id: doctorIdToCheck, 
          role: 'doctor' 
        } 
      });
      if (!doctor) return res.status(400).json({ message: 'Invalid doctorId' });
    }

    // Create update object with model field names
    const updateData = {};
    
    // Handle patient ID (accept both camelCase and snake_case input)
    if (patientId !== undefined || patient_id !== undefined) {
      updateData.patientId = patientId || patient_id;
    }
    
    // Handle doctor ID (accept both camelCase and snake_case input)
    if (doctorId !== undefined || doctor_id !== undefined) {
      updateData.doctorId = doctorId || doctor_id;
    }
    
    // Handle dates and times (accept both camelCase and snake_case input)
    if (appointmentDate !== undefined || appointmentdate !== undefined) {
      updateData.appointmentDate = appointmentDate || appointmentdate;
    }
    
    if (appointmentTime !== undefined || appointmenttime !== undefined) {
      updateData.appointmentTime = appointmentTime || appointmenttime;
    }
    
    // Handle other fields
    if (symptoms !== undefined) updateData.symptoms = symptoms;
    if (status !== undefined) updateData.status = status;
    if (isApproved !== undefined) updateData.isApproved = isApproved;
    if (notes !== undefined) updateData.notes = notes;

    await appointment.update(updateData);
    
    res.json(appointment);
  } catch (err) {
    console.error('Error updating appointment:', err);
    res.status(500).json({ message: 'Error updating appointment', error: err.message });
  }
});


// Delete appointment
app.delete('/api/appointments/:id', async (req, res) => {
  try {
    const appointment = await Appointment.findByPk(req.params.id);
    if (!appointment) return res.status(404).json({ message: 'Appointment not found' });
    
    await appointment.destroy();
    res.json({ message: 'Appointment deleted successfully' });
  } catch (err) {
    console.error('Error deleting appointment:', err);
    res.status(500).json({ message: 'Error deleting appointment', error: err.message });
  }
});


// Get all users
app.get('/api/users', async (req, res) => {
  try {
    const users = await User.findAll({
      attributes: [
        'id',
        'username',
        'fullname',
        'email',
        'role',
        'specialization',  // ✅ ตรวจสอบว่ามีฟิลด์นี้
        'contact',
        'profile_image'
      ]
    });

    // เพิ่ม log เพื่อตรวจสอบข้อมูล
    console.log('Users from DB:', users.map(u => u.toJSON()));

    const formatted = users.map(u => ({
      id: u.id,
      username: u.username,
      fullname: u.fullname || '',
      name: u.name || u.fullname || '',
      email: u.email || '',
      role: u.role,
      specialization: u.specialization || null,  // ✅ ต้องแน่ใจส่งมาด้วย
      contact: u.contact || '',
      profile_image: u.profile_image || ''
    }));

    res.json(formatted);
  } catch (err) {
    console.error('❌ Get users error:', err);
    res.status(500).json({ message: 'Error fetching users' });
  }
});

// Get user by ID
app.get('/api/users/:id', async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user);
  } catch (err) {
    console.error('❌ Get user error:', err);
    res.status(500).json({ message: 'Error fetching user' });
  }
});

// Create user (support profile_image upload)
app.post('/api/users', upload.single('profile_image'), async (req, res) => {
  try {
    const { username, fullname, email, role = 'patient', password, specialization } = req.body;


    if (!username) return res.status(400).json({ message: 'Username is required' });
    if (!fullname) return res.status(400).json({ message: 'Fullname is required' });
    if (!password) return res.status(400).json({ message: 'Password is required' });

    // Check username duplicate
    const existingUser = await User.findOne({ where: { username } });
    if (existingUser) return res.status(400).json({ message: 'Username already exists' });

    const hashedPassword = await bcrypt.hash(password, 10);

    const profile_image = req.file
      ? '/uploads/' + req.file.filename
      : '/uploads/default-avatar.png';

    const newUser = await User.create({
      username,
      fullname,
      email,
      role,
      specialization,
      password: hashedPassword,
      profile_image: profile_image || null
    });

    res.status(201).json(newUser);
  } catch (err) {
    console.error('❌ Create user error:', err);
    res.status(500).json({ message: 'Error creating user', error: String(err.message || err) });
  }
});

// Update user (support optional profile_image upload)
app.put('/api/users/:id', upload.single('profile_image'), async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    // ถ้ามีไฟล์อัพโหลดมา ให้ลบไฟล์เดิม (ถ้าไม่ใช่ default) และอัปเดต path ใหม่
    if (req.file) {
      if (user.profile_image && user.profile_image !== '/uploads/default-avatar.png') {
        const oldPath = path.join(__dirname, 'public', user.profile_image);
        if (fs.existsSync(oldPath)) {
          try { fs.unlinkSync(oldPath); } catch (e) { console.warn('⚠️ unlink old image failed:', e.message); }
        }
      }
      req.body.profile_image = '/uploads/' + req.file.filename;
    }

    // ถ้าจะอัปเดตรหัสผ่าน ให้ hash ก่อน
    if (req.body.password) {
      req.body.password = await bcrypt.hash(req.body.password, 10);
    }

    await user.update(req.body);
    res.json(user);
  } catch (err) {
    console.error('❌ Update user error:', err);
    res.status(500).json({ message: 'Error updating user', error: String(err.message || err) });
  }
});

// Delete user (cleanup image if not default)
app.delete('/api/users/:id', async (req, res) => {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (user.profile_image && user.profile_image !== '/uploads/default-avatar.png') {
      const imgPath = path.join(__dirname, 'public', user.profile_image);
      if (fs.existsSync(imgPath)) {
        try { fs.unlinkSync(imgPath); } catch (e) { console.warn('⚠️ unlink image failed:', e.message); }
      }
    }

    await user.destroy();
    res.json({ message: 'User deleted' });
  } catch (err) {
    console.error('❌ Delete user error:', err);
    res.status(500).json({ message: 'Error deleting user', error: String(err.message || err) });
  }
});
// Get all patients
app.get('/api/patients', async (req, res) => {
  try {
    const patients = await User.findAll({
      where: { role: 'patient' },
      attributes: ['id', 'fullname', 'email', 'contact']
    });
    res.json(patients); // ✅ ส่ง array ตรง ๆ
  } catch (err) {
    console.error('Error fetching patients:', err);
    res.status(500).json({ message: 'Error fetching patients', error: err.message });
  }
});

// Get all doctors
app.get('/api/doctors', async (req, res) => {
  try {
    const doctors = await User.findAll({
      where: { role: 'doctor' },
      attributes: ['id', 'fullname', 'email', 'specialization']
    });
    res.json(doctors); // ✅ ส่ง array ตรง ๆ
  } catch (err) {
    console.error('Error fetching doctors:', err);
    res.status(500).json({ message: 'Error fetching doctors', error: err.message });
  }
});


// ===================== Start Server =====================
app.listen(port, () => {
  console.log(`🚀 Server running at http://localhost:${port}`);
});
