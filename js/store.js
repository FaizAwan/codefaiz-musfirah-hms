/**
 * store.js — LocalStorage Data Layer, Integrity Rules & Billing Calculator
 *
 * Beginner Note:
 * This file acts like a lightweight database in your browser using localStorage.
 * It stores tables for:
 *   patients, doctors, wards, beds, admissions, opd, labTests, medicines, dispenses, bills
 *
 * Two critical hospital rules live here:
 *   1. ONE BED NEVER HOLDS TWO PATIENTS: admitPatient() and updateAdmission()
 *      verify bed availability and lock/unlock beds atomically.
 *   2. FINAL BILL ADDS EVERY CHARGE: calculatePatientCharges() pulls OPD fees,
 *      Ward/Bed stay charges (days * dailyRate), Lab test fees, Pharmacy
 *      dispensed medicines, plus any extra charges minus discount.
 */

const Store = (() => {
  const KEYS = {
    seeded: 'hms_seeded_v1',
    patients: 'hms_patients',
    doctors: 'hms_doctors',
    wards: 'hms_wards',
    beds: 'hms_beds',
    admissions: 'hms_admissions',
    opd: 'hms_opd',
    labTests: 'hms_lab_tests',
    medicines: 'hms_medicines',
    dispenses: 'hms_dispenses',
    bills: 'hms_bills'
  };

  function read(key) {
    try {
      return JSON.parse(localStorage.getItem(key) || '[]');
    } catch {
      return [];
    }
  }

  function write(key, rows) {
    localStorage.setItem(key, JSON.stringify(rows));
  }

  function todayISO() {
    return new Date().toISOString().slice(0, 10);
  }

  function makeId(prefix) {
    return `${prefix}-${Date.now().toString().slice(-5)}${Math.floor(10 + Math.random() * 89)}`;
  }

  function diffDaysInclusive(startISO, endISO) {
    const start = new Date(startISO);
    const end = new Date(endISO || todayISO());
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 1;
    const ms = end.getTime() - start.getTime();
    const days = Math.ceil(ms / (1000 * 60 * 60 * 24));
    return Math.max(1, days);
  }

  function seedIfNeeded() {
    if (localStorage.getItem(KEYS.seeded) === 'true') return;

    const patients = [
      { id: 'PAT-1001', name: 'Zainab Fatima', age: 32, gender: 'Female', phone: '0300-1122334', bloodGroup: 'B+', address: '14 Peach Blossom Ave', emergencyContact: '0300-9988776', createdAt: '2026-11-20' },
      { id: 'PAT-1002', name: 'Omar Farooq',   age: 48, gender: 'Male',   phone: '0321-4455667', bloodGroup: 'O+', address: '88 Maroon Crescent',   emergencyContact: '0321-7766554', createdAt: '2026-11-25' },
      { id: 'PAT-1003', name: 'Mariam Naveed', age: 27, gender: 'Female', phone: '0333-8899001', bloodGroup: 'A+', address: '22 Garden View Rd',    emergencyContact: '0333-1122009', createdAt: '2026-12-01' },
      { id: 'PAT-1004', name: 'Tariq Mahmood', age: 61, gender: 'Male',   phone: '0345-2233445', bloodGroup: 'AB+', address: '5 Crescent Heights',   emergencyContact: '0345-6655443', createdAt: '2026-12-03' }
    ];

    const doctors = [
      { id: 'DOC-101', name: 'Dr. Hamza Siddiqui', specialty: 'Cardiology',       phone: '0301-1002001', consultationFee: 80, status: 'Active' },
      { id: 'DOC-102', name: 'Dr. Nadia Qureshi',  specialty: 'General Medicine', phone: '0302-1002002', consultationFee: 50, status: 'Active' },
      { id: 'DOC-103', name: 'Dr. Salman Mirza',   specialty: 'Orthopedics',      phone: '0303-1002003', consultationFee: 70, status: 'Active' }
    ];

    const wards = [
      { id: 'WRD-01', name: 'General Ward A', type: 'General', floor: '1st Floor', dailyRate: 60 },
      { id: 'WRD-02', name: 'Private Suite',  type: 'Private', floor: '2nd Floor', dailyRate: 150 },
      { id: 'WRD-03', name: 'Intensive Care (ICU)', type: 'ICU', floor: '3rd Floor', dailyRate: 300 }
    ];

    const beds = [
      { id: 'BED-A1', code: 'A-101', wardId: 'WRD-01', status: 'Occupied',  currentPatientId: 'PAT-1002', currentAdmissionId: 'ADM-3001' },
      { id: 'BED-A2', code: 'A-102', wardId: 'WRD-01', status: 'Available', currentPatientId: null,       currentAdmissionId: null },
      { id: 'BED-A3', code: 'A-103', wardId: 'WRD-01', status: 'Available', currentPatientId: null,       currentAdmissionId: null },
      { id: 'BED-P1', code: 'P-201', wardId: 'WRD-02', status: 'Occupied',  currentPatientId: 'PAT-1003', currentAdmissionId: 'ADM-3002' },
      { id: 'BED-P2', code: 'P-202', wardId: 'WRD-02', status: 'Available', currentPatientId: null,       currentAdmissionId: null },
      { id: 'BED-I1', code: 'I-301', wardId: 'WRD-03', status: 'Available', currentPatientId: null,       currentAdmissionId: null },
      { id: 'BED-I2', code: 'I-302', wardId: 'WRD-03', status: 'Available', currentPatientId: null,       currentAdmissionId: null }
    ];

    const admissions = [
      { id: 'ADM-3000', patientId: 'PAT-1001', doctorId: 'DOC-102', wardId: 'WRD-01', bedId: 'BED-A2', admitDate: '2026-11-22', dischargeDate: '2026-11-24', reason: 'Severe dehydration & fever observation', status: 'Discharged', notes: 'Recovered well, discharged with oral hydration.' },
      { id: 'ADM-3001', patientId: 'PAT-1002', doctorId: 'DOC-101', wardId: 'WRD-01', bedId: 'BED-A1', admitDate: '2026-12-04', dischargeDate: '',           reason: 'Hypertension monitoring',               status: 'Admitted',   notes: 'BP stabilized under observation.' },
      { id: 'ADM-3002', patientId: 'PAT-1003', doctorId: 'DOC-103', wardId: 'WRD-02', bedId: 'BED-P1', admitDate: '2026-12-05', dischargeDate: '',           reason: 'Post-fracture recovery',                status: 'Admitted',   notes: 'Physiotherapy scheduled.' }
    ];

    const opd = [
      { id: 'OPD-2001', patientId: 'PAT-1001', doctorId: 'DOC-102', visitDate: '2026-11-21', symptoms: 'High fever and fatigue',      diagnosis: 'Viral Fever',         prescription: 'Paracetamol 500mg, ORS',      consultationFee: 50, status: 'Completed' },
      { id: 'OPD-2002', patientId: 'PAT-1002', doctorId: 'DOC-101', visitDate: '2026-12-04', symptoms: 'Chest tightness, dizziness',  diagnosis: 'Stage 2 Hypertension', prescription: 'Amlodipine 5mg daily',        consultationFee: 80, status: 'Completed' },
      { id: 'OPD-2003', patientId: 'PAT-1004', doctorId: 'DOC-103', visitDate: '2026-12-06', symptoms: 'Knee joint pain',             diagnosis: 'Osteoarthritis',       prescription: 'Ibuprofen 400mg, Gel',        consultationFee: 70, status: 'Completed' }
    ];

    const labTests = [
      { id: 'LAB-4001', patientId: 'PAT-1001', doctorId: 'DOC-102', testName: 'Complete Blood Count (CBC)', orderDate: '2026-11-21', result: 'WBC mildly elevated; resolving', status: 'Completed', fee: 35 },
      { id: 'LAB-4002', patientId: 'PAT-1002', doctorId: 'DOC-101', testName: 'Lipid Profile & ECG',       orderDate: '2026-12-04', result: 'LDL 145 mg/dL, sinus rhythm',    status: 'Completed', fee: 75 },
      { id: 'LAB-4003', patientId: 'PAT-1003', doctorId: 'DOC-103', testName: 'X-Ray Right Ankle',         orderDate: '2026-12-05', result: 'Pending radiologist review',     status: 'Pending',   fee: 60 },
      { id: 'LAB-4004', patientId: 'PAT-1004', doctorId: 'DOC-103', testName: 'Serum Uric Acid',           orderDate: '2026-12-06', result: 'Sample collected',               status: 'Pending',   fee: 40 }
    ];

    const medicines = [
      { id: 'MED-5001', name: 'Paracetamol 500mg',  category: 'Analgesic',      stock: 180, unitPrice: 2,  expiryDate: '2027-10-01' },
      { id: 'MED-5002', name: 'Amlodipine 5mg',     category: 'Cardiovascular', stock: 95,  unitPrice: 5,  expiryDate: '2027-08-15' },
      { id: 'MED-5003', name: 'Amoxicillin 500mg',  category: 'Antibiotic',     stock: 14,  unitPrice: 8,  expiryDate: '2027-05-20' },
      { id: 'MED-5004', name: 'Ibuprofen 400mg',    category: 'Anti-inflammatory', stock: 120, unitPrice: 3, expiryDate: '2028-01-10' },
      { id: 'MED-5005', name: 'ORS Sachet Pack',    category: 'Hydration',      stock: 12,  unitPrice: 4,  expiryDate: '2027-12-01' }
    ];

    const dispenses = [
      { id: 'DSP-6001', patientId: 'PAT-1001', medicineId: 'MED-5001', medicineName: 'Paracetamol 500mg', quantity: 10, unitPrice: 2, totalPrice: 20, dispenseDate: '2026-11-22' },
      { id: 'DSP-6002', patientId: 'PAT-1001', medicineId: 'MED-5005', medicineName: 'ORS Sachet Pack',   quantity: 5,  unitPrice: 4, totalPrice: 20, dispenseDate: '2026-11-22' },
      { id: 'DSP-6003', patientId: 'PAT-1002', medicineId: 'MED-5002', medicineName: 'Amlodipine 5mg',    quantity: 14, unitPrice: 5, totalPrice: 70, dispenseDate: '2026-12-04' },
      { id: 'DSP-6004', patientId: 'PAT-1004', medicineId: 'MED-5004', medicineName: 'Ibuprofen 400mg',   quantity: 10, unitPrice: 3, totalPrice: 30, dispenseDate: '2026-12-06' }
    ];

    // Pre-computed full bill for PAT-1001: OPD ($50) + 2 days General Ward ($120) + CBC ($35) + Pharmacy ($40) = $245
    const bills = [
      {
        id: 'BILL-7001',
        patientId: 'PAT-1001',
        billDate: '2026-11-24',
        opdTotal: 50,
        bedTotal: 120,
        labTotal: 35,
        pharmacyTotal: 40,
        extraCharges: 0,
        discount: 0,
        grandTotal: 245,
        paidAmount: 245,
        balanceDue: 0,
        status: 'Paid',
        notes: 'Full settlement on discharge.',
        breakdown: {
          opdItems: [{ id: 'OPD-2001', label: 'OPD Visit 2026-11-21 (Viral Fever)', amount: 50 }],
          admissionItems: [{ id: 'ADM-3000', label: 'General Ward A · Bed A-102 (2 day(s) × $60)', amount: 120 }],
          labItems: [{ id: 'LAB-4001', label: 'Complete Blood Count (CBC)', amount: 35 }],
          pharmacyItems: [
            { id: 'DSP-6001', label: 'Paracetamol 500mg × 10', amount: 20 },
            { id: 'DSP-6002', label: 'ORS Sachet Pack × 5', amount: 20 }
          ]
        }
      }
    ];

    write(KEYS.patients, patients);
    write(KEYS.doctors, doctors);
    write(KEYS.wards, wards);
    write(KEYS.beds, beds);
    write(KEYS.admissions, admissions);
    write(KEYS.opd, opd);
    write(KEYS.labTests, labTests);
    write(KEYS.medicines, medicines);
    write(KEYS.dispenses, dispenses);
    write(KEYS.bills, bills);
    localStorage.setItem(KEYS.seeded, 'true');
  }

  // --- Generic Read Helpers ---
  function getAll(tableKey) {
    seedIfNeeded();
    return read(KEYS[tableKey]);
  }

  function findById(tableKey, id) {
    return getAll(tableKey).find((r) => r.id === id) || null;
  }

  function getPatientName(patientId) {
    const p = findById('patients', patientId);
    return p ? p.name : patientId || '—';
  }

  function getDoctorName(doctorId) {
    const d = findById('doctors', doctorId);
    return d ? d.name : doctorId || '—';
  }

  function getWardName(wardId) {
    const w = findById('wards', wardId);
    return w ? w.name : wardId || '—';
  }

  function getBedCode(bedId) {
    const b = findById('beds', bedId);
    return b ? b.code : bedId || '—';
  }

  // --- Patients CRUD ---
  function addPatient(data) {
    const list = getAll('patients');
    const item = {
      id: makeId('PAT'),
      name: data.name.trim(),
      age: Number(data.age),
      gender: data.gender,
      phone: data.phone.trim(),
      bloodGroup: data.bloodGroup,
      address: data.address.trim(),
      emergencyContact: data.emergencyContact.trim(),
      createdAt: todayISO()
    };
    list.push(item);
    write(KEYS.patients, list);
    return item;
  }

  function updatePatient(id, data) {
    const list = getAll('patients');
    const idx = list.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error('Patient not found.');
    list[idx] = { ...list[idx], ...data, age: Number(data.age) };
    write(KEYS.patients, list);
    return list[idx];
  }

  function deletePatient(id) {
    const activeAdm = getAll('admissions').some((a) => a.patientId === id && a.status === 'Admitted');
    if (activeAdm) {
      throw new Error('Cannot delete a patient who is currently admitted. Discharge them first.');
    }
    write(KEYS.patients, getAll('patients').filter((p) => p.id !== id));
  }

  // --- Doctors CRUD ---
  function addDoctor(data) {
    const list = getAll('doctors');
    const item = {
      id: makeId('DOC'),
      name: data.name.trim(),
      specialty: data.specialty.trim(),
      phone: data.phone.trim(),
      consultationFee: Number(data.consultationFee) || 0,
      status: data.status || 'Active'
    };
    list.push(item);
    write(KEYS.doctors, list);
    return item;
  }

  function updateDoctor(id, data) {
    const list = getAll('doctors');
    const idx = list.findIndex((d) => d.id === id);
    if (idx === -1) throw new Error('Doctor not found.');
    list[idx] = { ...list[idx], ...data, consultationFee: Number(data.consultationFee) || 0 };
    write(KEYS.doctors, list);
    return list[idx];
  }

  function deleteDoctor(id) {
    write(KEYS.doctors, getAll('doctors').filter((d) => d.id !== id));
  }

  // --- OPD CRUD ---
  function addOpd(data) {
    const doc = findById('doctors', data.doctorId);
    const fee = data.consultationFee !== '' && data.consultationFee !== undefined
      ? Number(data.consultationFee)
      : (doc ? doc.consultationFee : 0);
    const list = getAll('opd');
    const item = {
      id: makeId('OPD'),
      patientId: data.patientId,
      doctorId: data.doctorId,
      visitDate: data.visitDate || todayISO(),
      symptoms: data.symptoms.trim(),
      diagnosis: data.diagnosis.trim(),
      prescription: data.prescription.trim(),
      consultationFee: fee,
      status: data.status || 'Completed'
    };
    list.push(item);
    write(KEYS.opd, list);
    return item;
  }

  function updateOpd(id, data) {
    const list = getAll('opd');
    const idx = list.findIndex((o) => o.id === id);
    if (idx === -1) throw new Error('OPD record not found.');
    list[idx] = { ...list[idx], ...data, consultationFee: Number(data.consultationFee) || 0 };
    write(KEYS.opd, list);
    return list[idx];
  }

  function deleteOpd(id) {
    write(KEYS.opd, getAll('opd').filter((o) => o.id !== id));
  }

  // --- Wards CRUD ---
  function addWard(data) {
    const list = getAll('wards');
    const item = {
      id: makeId('WRD'),
      name: data.name.trim(),
      type: data.type,
      floor: data.floor.trim(),
      dailyRate: Number(data.dailyRate) || 0
    };
    list.push(item);
    write(KEYS.wards, list);
    return item;
  }

  function updateWard(id, data) {
    const list = getAll('wards');
    const idx = list.findIndex((w) => w.id === id);
    if (idx === -1) throw new Error('Ward not found.');
    list[idx] = { ...list[idx], ...data, dailyRate: Number(data.dailyRate) || 0 };
    write(KEYS.wards, list);
    return list[idx];
  }

  function deleteWard(id) {
    const wardBeds = getAll('beds').filter((b) => b.wardId === id);
    if (wardBeds.some((b) => b.status === 'Occupied')) {
      throw new Error('Cannot delete a ward that still has occupied beds.');
    }
    write(KEYS.wards, getAll('wards').filter((w) => w.id !== id));
    write(KEYS.beds, getAll('beds').filter((b) => b.wardId !== id));
  }

  // --- Beds CRUD ---
  function addBed(data) {
    const list = getAll('beds');
    const code = data.code.trim().toUpperCase();
    if (list.some((b) => b.code.toUpperCase() === code)) {
      throw new Error(`Bed code "${code}" already exists.`);
    }
    const item = {
      id: makeId('BED'),
      code,
      wardId: data.wardId,
      status: 'Available',
      currentPatientId: null,
      currentAdmissionId: null
    };
    list.push(item);
    write(KEYS.beds, list);
    return item;
  }

  function updateBed(id, data) {
    const beds = getAll('beds');
    const idx = beds.findIndex((b) => b.id === id);
    if (idx === -1) throw new Error('Bed not found.');

    const activeAdm = getAll('admissions').find((a) => a.bedId === id && a.status === 'Admitted');
    if (activeAdm && data.status === 'Available') {
      throw new Error(`Bed ${beds[idx].code} is currently assigned to an active admission (${activeAdm.id}). Discharge the patient first.`);
    }

    const code = data.code.trim().toUpperCase();
    if (beds.some((b) => b.id !== id && b.code.toUpperCase() === code)) {
      throw new Error(`Bed code "${code}" already exists.`);
    }

    beds[idx] = { ...beds[idx], code, wardId: data.wardId, status: activeAdm ? 'Occupied' : (data.status || beds[idx].status) };
    write(KEYS.beds, beds);
    return beds[idx];
  }

  function deleteBed(id) {
    const bed = findById('beds', id);
    if (!bed) throw new Error('Bed not found.');
    const activeAdm = getAll('admissions').some((a) => a.bedId === id && a.status === 'Admitted');
    if (bed.status === 'Occupied' || activeAdm) {
      throw new Error(`Bed ${bed.code} is currently occupied and cannot be deleted.`);
    }
    write(KEYS.beds, getAll('beds').filter((b) => b.id !== id));
  }

  // --- Admissions & Discharge (STRICT 1 BED = MAX 1 PATIENT) ---
  function admitPatient(data) {
    const admissions = getAll('admissions');
    const beds = getAll('beds');
    const bedIdx = beds.findIndex((b) => b.id === data.bedId);

    if (bedIdx === -1) throw new Error('Selected bed does not exist.');
    const bed = beds[bedIdx];

    // Rule check 1: Bed must be Available and have no active admission pointing to it
    const conflictingAdmission = admissions.find((a) => a.bedId === data.bedId && a.status === 'Admitted');
    if (bed.status !== 'Available' || bed.currentPatientId || conflictingAdmission) {
      throw new Error(`Bed ${bed.code} is already occupied! One bed can never hold two patients.`);
    }

    // Rule check 2: Same patient cannot be admitted to two beds at the same time
    const alreadyAdmitted = admissions.find((a) => a.patientId === data.patientId && a.status === 'Admitted');
    if (alreadyAdmitted) {
      throw new Error(`Patient is already admitted in bed ${getBedCode(alreadyAdmitted.bedId)}. Discharge first before re-admitting.`);
    }

    const newAdmission = {
      id: makeId('ADM'),
      patientId: data.patientId,
      doctorId: data.doctorId,
      wardId: bed.wardId,
      bedId: bed.id,
      admitDate: data.admitDate || todayISO(),
      dischargeDate: '',
      reason: data.reason.trim(),
      status: 'Admitted',
      notes: (data.notes || '').trim()
    };

    // Lock the bed atomically
    beds[bedIdx] = {
      ...bed,
      status: 'Occupied',
      currentPatientId: data.patientId,
      currentAdmissionId: newAdmission.id
    };

    admissions.push(newAdmission);
    write(KEYS.beds, beds);
    write(KEYS.admissions, admissions);
    return newAdmission;
  }

  function updateAdmission(id, data) {
    const admissions = getAll('admissions');
    const beds = getAll('beds');
    const idx = admissions.findIndex((a) => a.id === id);
    if (idx === -1) throw new Error('Admission record not found.');

    const existing = admissions[idx];
    const targetBedId = data.bedId || existing.bedId;
    const targetStatus = data.status || existing.status;

    if (targetStatus === 'Admitted') {
      // Check no OTHER active admission uses targetBedId
      const conflict = admissions.find((a) => a.id !== id && a.bedId === targetBedId && a.status === 'Admitted');
      const targetBed = beds.find((b) => b.id === targetBedId);
      if (!targetBed) throw new Error('Selected bed not found.');
      if (conflict || (targetBed.status === 'Occupied' && targetBed.currentAdmissionId !== id)) {
        throw new Error(`Bed ${targetBed.code} is already occupied! One bed can never hold two patients.`);
      }

      // Check patient isn't actively admitted elsewhere
      const patientConflict = admissions.find((a) => a.id !== id && a.patientId === data.patientId && a.status === 'Admitted');
      if (patientConflict) {
        throw new Error('This patient already has another active admission.');
      }

      // Release old bed if bed changed
      if (existing.bedId !== targetBedId) {
        const oldIdx = beds.findIndex((b) => b.id === existing.bedId);
        if (oldIdx !== -1 && beds[oldIdx].currentAdmissionId === id) {
          beds[oldIdx] = { ...beds[oldIdx], status: 'Available', currentPatientId: null, currentAdmissionId: null };
        }
      }

      // Occupy target bed
      const newBedIdx = beds.findIndex((b) => b.id === targetBedId);
      beds[newBedIdx] = {
        ...beds[newBedIdx],
        status: 'Occupied',
        currentPatientId: data.patientId,
        currentAdmissionId: id
      };

      admissions[idx] = {
        ...existing,
        ...data,
        wardId: beds[newBedIdx].wardId,
        bedId: targetBedId,
        dischargeDate: '',
        status: 'Admitted'
      };
    } else {
      // Discharged: free the bed
      const oldIdx = beds.findIndex((b) => b.id === existing.bedId);
      if (oldIdx !== -1 && beds[oldIdx].currentAdmissionId === id) {
        beds[oldIdx] = { ...beds[oldIdx], status: 'Available', currentPatientId: null, currentAdmissionId: null };
      }
      admissions[idx] = {
        ...existing,
        ...data,
        status: 'Discharged',
        dischargeDate: data.dischargeDate || existing.dischargeDate || todayISO()
      };
    }

    write(KEYS.beds, beds);
    write(KEYS.admissions, admissions);
    return admissions[idx];
  }

  function dischargeAdmission(id, dischargeDate = todayISO(), notes = '') {
    const existing = findById('admissions', id);
    if (!existing) throw new Error('Admission not found.');
    if (existing.status === 'Discharged') throw new Error('Patient is already discharged.');
    return updateAdmission(id, {
      ...existing,
      status: 'Discharged',
      dischargeDate,
      notes: notes || existing.notes
    });
  }

  function deleteAdmission(id) {
    const existing = findById('admissions', id);
    if (!existing) throw new Error('Admission not found.');
    if (existing.status === 'Admitted') {
      const beds = getAll('beds');
      const bIdx = beds.findIndex((b) => b.id === existing.bedId);
      if (bIdx !== -1 && beds[bIdx].currentAdmissionId === id) {
        beds[bIdx] = { ...beds[bIdx], status: 'Available', currentPatientId: null, currentAdmissionId: null };
        write(KEYS.beds, beds);
      }
    }
    write(KEYS.admissions, getAll('admissions').filter((a) => a.id !== id));
  }

  // --- Lab Tests CRUD ---
  function addLabTest(data) {
    const list = getAll('labTests');
    const item = {
      id: makeId('LAB'),
      patientId: data.patientId,
      doctorId: data.doctorId,
      testName: data.testName.trim(),
      orderDate: data.orderDate || todayISO(),
      result: (data.result || 'Pending').trim(),
      status: data.status || 'Pending',
      fee: Number(data.fee) || 0
    };
    list.push(item);
    write(KEYS.labTests, list);
    return item;
  }

  function updateLabTest(id, data) {
    const list = getAll('labTests');
    const idx = list.findIndex((t) => t.id === id);
    if (idx === -1) throw new Error('Lab test not found.');
    list[idx] = { ...list[idx], ...data, fee: Number(data.fee) || 0 };
    write(KEYS.labTests, list);
    return list[idx];
  }

  function deleteLabTest(id) {
    write(KEYS.labTests, getAll('labTests').filter((t) => t.id !== id));
  }

  // --- Medicines & Pharmacy Dispensing CRUD ---
  function addMedicine(data) {
    const list = getAll('medicines');
    const item = {
      id: makeId('MED'),
      name: data.name.trim(),
      category: data.category.trim(),
      stock: Number(data.stock) || 0,
      unitPrice: Number(data.unitPrice) || 0,
      expiryDate: data.expiryDate
    };
    list.push(item);
    write(KEYS.medicines, list);
    return item;
  }

  function updateMedicine(id, data) {
    const list = getAll('medicines');
    const idx = list.findIndex((m) => m.id === id);
    if (idx === -1) throw new Error('Medicine not found.');
    list[idx] = {
      ...list[idx],
      ...data,
      stock: Number(data.stock) || 0,
      unitPrice: Number(data.unitPrice) || 0
    };
    write(KEYS.medicines, list);
    return list[idx];
  }

  function deleteMedicine(id) {
    write(KEYS.medicines, getAll('medicines').filter((m) => m.id !== id));
  }

  function dispenseMedicine({ patientId, medicineId, quantity, dispenseDate }) {
    const qty = Number(quantity);
    if (!qty || qty <= 0) throw new Error('Quantity must be greater than zero.');

    const medicines = getAll('medicines');
    const mIdx = medicines.findIndex((m) => m.id === medicineId);
    if (mIdx === -1) throw new Error('Medicine not found.');
    if (medicines[mIdx].stock < qty) {
      throw new Error(`Insufficient stock for ${medicines[mIdx].name}. Available: ${medicines[mIdx].stock}.`);
    }

    medicines[mIdx].stock -= qty;
    write(KEYS.medicines, medicines);

    const dispenses = getAll('dispenses');
    const record = {
      id: makeId('DSP'),
      patientId,
      medicineId,
      medicineName: medicines[mIdx].name,
      quantity: qty,
      unitPrice: medicines[mIdx].unitPrice,
      totalPrice: qty * medicines[mIdx].unitPrice,
      dispenseDate: dispenseDate || todayISO()
    };
    dispenses.push(record);
    write(KEYS.dispenses, dispenses);
    return record;
  }

  function deleteDispense(id) {
    const dispenses = getAll('dispenses');
    const rec = dispenses.find((d) => d.id === id);
    if (!rec) throw new Error('Dispense record not found.');

    // Restore stock when deleting a dispense entry
    const medicines = getAll('medicines');
    const mIdx = medicines.findIndex((m) => m.id === rec.medicineId);
    if (mIdx !== -1) {
      medicines[mIdx].stock += Number(rec.quantity) || 0;
      write(KEYS.medicines, medicines);
    }
    write(KEYS.dispenses, dispenses.filter((d) => d.id !== id));
  }

  // --- Final Billing Engine (AUTOMATICALLY ADDS EVERY CHARGE) ---
  function calculatePatientCharges(patientId) {
    const opdItems = getAll('opd')
      .filter((o) => o.patientId === patientId)
      .map((o) => ({
        id: o.id,
        label: `OPD Visit ${o.visitDate} (${o.diagnosis || 'Consultation'})`,
        amount: Number(o.consultationFee) || 0
      }));
    const opdTotal = opdItems.reduce((sum, x) => sum + x.amount, 0);

    const wards = getAll('wards');
    const admissionItems = getAll('admissions')
      .filter((a) => a.patientId === patientId)
      .map((a) => {
        const ward = wards.find((w) => w.id === a.wardId);
        const dailyRate = ward ? Number(ward.dailyRate) : 0;
        const endDate = a.status === 'Discharged' && a.dischargeDate ? a.dischargeDate : todayISO();
        const days = diffDaysInclusive(a.admitDate, endDate);
        const amount = days * dailyRate;
        return {
          id: a.id,
          label: `${ward ? ward.name : 'Ward'} · Bed ${getBedCode(a.bedId)} (${days} day(s) × $${dailyRate})`,
          amount
        };
      });
    const bedTotal = admissionItems.reduce((sum, x) => sum + x.amount, 0);

    const labItems = getAll('labTests')
      .filter((t) => t.patientId === patientId && t.status !== 'Cancelled')
      .map((t) => ({
        id: t.id,
        label: `${t.testName} (${t.orderDate})`,
        amount: Number(t.fee) || 0
      }));
    const labTotal = labItems.reduce((sum, x) => sum + x.amount, 0);

    const pharmacyItems = getAll('dispenses')
      .filter((d) => d.patientId === patientId)
      .map((d) => ({
        id: d.id,
        label: `${d.medicineName} × ${d.quantity} (@ $${d.unitPrice})`,
        amount: Number(d.totalPrice) || 0
      }));
    const pharmacyTotal = pharmacyItems.reduce((sum, x) => sum + x.amount, 0);

    const subtotal = opdTotal + bedTotal + labTotal + pharmacyTotal;

    return {
      opdItems,
      opdTotal,
      admissionItems,
      bedTotal,
      labItems,
      labTotal,
      pharmacyItems,
      pharmacyTotal,
      subtotal
    };
  }

  function computeBillStatus(grandTotal, paidAmount) {
    if (paidAmount >= grandTotal && grandTotal > 0) return 'Paid';
    if (grandTotal === 0) return 'Paid';
    if (paidAmount > 0) return 'Partial';
    return 'Unpaid';
  }

  function createBill({ patientId, billDate, extraCharges = 0, discount = 0, paidAmount = 0, notes = '' }) {
    const charges = calculatePatientCharges(patientId);
    const extra = Math.max(0, Number(extraCharges) || 0);
    const disc = Math.max(0, Number(discount) || 0);
    const grandTotal = Math.max(0, charges.subtotal + extra - disc);
    const paid = Math.max(0, Math.min(grandTotal, Number(paidAmount) || 0));
    const balanceDue = Math.max(0, grandTotal - paid);

    const bill = {
      id: makeId('BILL'),
      patientId,
      billDate: billDate || todayISO(),
      opdTotal: charges.opdTotal,
      bedTotal: charges.bedTotal,
      labTotal: charges.labTotal,
      pharmacyTotal: charges.pharmacyTotal,
      extraCharges: extra,
      discount: disc,
      grandTotal,
      paidAmount: paid,
      balanceDue,
      status: computeBillStatus(grandTotal, paid),
      notes: notes.trim(),
      breakdown: {
        opdItems: charges.opdItems,
        admissionItems: charges.admissionItems,
        labItems: charges.labItems,
        pharmacyItems: charges.pharmacyItems
      }
    };

    const bills = getAll('bills');
    bills.push(bill);
    write(KEYS.bills, bills);
    return bill;
  }

  function updateBill(id, { extraCharges, discount, paidAmount, notes, recalculate = true }) {
    const bills = getAll('bills');
    const idx = bills.findIndex((b) => b.id === id);
    if (idx === -1) throw new Error('Bill not found.');

    const existing = bills[idx];
    const charges = recalculate
      ? calculatePatientCharges(existing.patientId)
      : {
          opdTotal: existing.opdTotal,
          bedTotal: existing.bedTotal,
          labTotal: existing.labTotal,
          pharmacyTotal: existing.pharmacyTotal,
          subtotal: existing.opdTotal + existing.bedTotal + existing.labTotal + existing.pharmacyTotal,
          opdItems: existing.breakdown?.opdItems || [],
          admissionItems: existing.breakdown?.admissionItems || [],
          labItems: existing.breakdown?.labItems || [],
          pharmacyItems: existing.breakdown?.pharmacyItems || []
        };

    const extra = Math.max(0, Number(extraCharges) || 0);
    const disc = Math.max(0, Number(discount) || 0);
    const grandTotal = Math.max(0, charges.subtotal + extra - disc);
    const paid = Math.max(0, Math.min(grandTotal, Number(paidAmount) || 0));
    const balanceDue = Math.max(0, grandTotal - paid);

    bills[idx] = {
      ...existing,
      opdTotal: charges.opdTotal,
      bedTotal: charges.bedTotal,
      labTotal: charges.labTotal,
      pharmacyTotal: charges.pharmacyTotal,
      extraCharges: extra,
      discount: disc,
      grandTotal,
      paidAmount: paid,
      balanceDue,
      status: computeBillStatus(grandTotal, paid),
      notes: (notes !== undefined ? notes : existing.notes).trim(),
      breakdown: {
        opdItems: charges.opdItems,
        admissionItems: charges.admissionItems,
        labItems: charges.labItems,
        pharmacyItems: charges.pharmacyItems
      }
    };
    write(KEYS.bills, bills);
    return bills[idx];
  }

  function deleteBill(id) {
    write(KEYS.bills, getAll('bills').filter((b) => b.id !== id));
  }

  // --- Dashboard Summary Totals ---
  function getDashboardTotals(session) {
    seedIfNeeded();
    if (session && session.role === 'patient') {
      const pid = session.linkedPatientId;
      const myOpd = getAll('opd').filter((o) => o.patientId === pid);
      const myAdm = getAll('admissions').filter((a) => a.patientId === pid);
      const myLab = getAll('labTests').filter((t) => t.patientId === pid);
      const myDisp = getAll('dispenses').filter((d) => d.patientId === pid);
      const myBills = getAll('bills').filter((b) => b.patientId === pid);
      const totalBilled = myBills.reduce((s, b) => s + b.grandTotal, 0);
      const totalDue = myBills.reduce((s, b) => s + b.balanceDue, 0);
      return {
        isPatient: true,
        opdCount: myOpd.length,
        admissionCount: myAdm.length,
        activeAdmission: myAdm.find((a) => a.status === 'Admitted') || null,
        labCount: myLab.length,
        pendingLabCount: myLab.filter((t) => t.status === 'Pending').length,
        medicineCount: myDisp.length,
        billCount: myBills.length,
        totalBilled,
        totalDue
      };
    }

    const patients = getAll('patients');
    const doctors = getAll('doctors');
    const wards = getAll('wards');
    const beds = getAll('beds');
    const admissions = getAll('admissions');
    const opd = getAll('opd');
    const labTests = getAll('labTests');
    const medicines = getAll('medicines');
    const bills = getAll('bills');

    const occupiedBeds = beds.filter((b) => b.status === 'Occupied').length;
    const totalRevenue = bills.reduce((s, b) => s + (Number(b.paidAmount) || 0), 0);
    const pendingDues = bills.reduce((s, b) => s + (Number(b.balanceDue) || 0), 0);

    return {
      isPatient: false,
      totalPatients: patients.length,
      totalDoctors: doctors.length,
      totalWards: wards.length,
      totalBeds: beds.length,
      occupiedBeds,
      availableBeds: beds.length - occupiedBeds,
      activeAdmissions: admissions.filter((a) => a.status === 'Admitted').length,
      totalOpd: opd.length,
      totalLabTests: labTests.length,
      pendingLabTests: labTests.filter((t) => t.status === 'Pending').length,
      totalMedicines: medicines.length,
      lowStockMedicines: medicines.filter((m) => m.stock <= 20).length,
      totalBills: bills.length,
      totalRevenue,
      pendingDues
    };
  }

  return {
    todayISO,
    diffDaysInclusive,
    seedIfNeeded,
    getAll,
    findById,
    getPatientName,
    getDoctorName,
    getWardName,
    getBedCode,
    addPatient,
    updatePatient,
    deletePatient,
    addDoctor,
    updateDoctor,
    deleteDoctor,
    addOpd,
    updateOpd,
    deleteOpd,
    addWard,
    updateWard,
    deleteWard,
    addBed,
    updateBed,
    deleteBed,
    admitPatient,
    updateAdmission,
    dischargeAdmission,
    deleteAdmission,
    addLabTest,
    updateLabTest,
    deleteLabTest,
    addMedicine,
    updateMedicine,
    deleteMedicine,
    dispenseMedicine,
    deleteDispense,
    calculatePatientCharges,
    createBill,
    updateBill,
    deleteBill,
    getDashboardTotals
  };
})();
