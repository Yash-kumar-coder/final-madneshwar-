import { db } from './config.js';
import { 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  getDocs, 
  updateDoc, 
  deleteDoc, 
  query, 
  orderBy, 
  serverTimestamp,
  addDoc
} from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";

const SHIPMENTS_COLLECTION = 'shipments';
const TIMELINE_SUBCOLLECTION = 'timeline';

// Create a new shipment
export const createShipment = async (shipmentData) => {
  try {
    // Document ID is the Tracking Number
    const docRef = doc(db, SHIPMENTS_COLLECTION, shipmentData.trackingNumber);
    
    // Add server timestamp
    const dataToSave = {
      ...shipmentData,
      createdAt: serverTimestamp()
    };
    
    await setDoc(docRef, dataToSave);
    return { success: true };
  } catch (error) {
    console.error("Error creating shipment: ", error);
    return { success: false, error: error.message };
  }
};

// Get all shipments
export const getAllShipments = async () => {
  try {
    const shipmentsRef = collection(db, SHIPMENTS_COLLECTION);
    const q = query(shipmentsRef, orderBy('createdAt', 'desc'));
    const querySnapshot = await getDocs(q);
    
    const shipments = [];
    querySnapshot.forEach((doc) => {
      shipments.push(doc.data());
    });
    
    return { success: true, data: shipments };
  } catch (error) {
    console.error("Error fetching shipments: ", error);
    return { success: false, error: error.message };
  }
};

// Get a single shipment by tracking number
export const getShipment = async (trackingNumber) => {
  try {
    const docRef = doc(db, SHIPMENTS_COLLECTION, trackingNumber);
    const docSnap = await getDoc(docRef);
    
    if (docSnap.exists()) {
      return { success: true, data: docSnap.data() };
    } else {
      return { success: false, error: "Shipment not found" };
    }
  } catch (error) {
    console.error("Error fetching shipment: ", error);
    return { success: false, error: error.message };
  }
};

// Update a shipment
export const updateShipment = async (trackingNumber, updateData) => {
  try {
    const docRef = doc(db, SHIPMENTS_COLLECTION, trackingNumber);
    await updateDoc(docRef, updateData);
    return { success: true };
  } catch (error) {
    console.error("Error updating shipment: ", error);
    return { success: false, error: error.message };
  }
};

// Delete a shipment
export const deleteShipmentData = async (trackingNumber) => {
  try {
    const docRef = doc(db, SHIPMENTS_COLLECTION, trackingNumber);
    await deleteDoc(docRef);
    return { success: true };
  } catch (error) {
    console.error("Error deleting shipment: ", error);
    return { success: false, error: error.message };
  }
};

// Add a timeline entry to a shipment
export const addTimelineEntry = async (trackingNumber, timelineData) => {
  try {
    const timelineRef = collection(db, SHIPMENTS_COLLECTION, trackingNumber, TIMELINE_SUBCOLLECTION);
    
    const dataToSave = {
      ...timelineData,
      timestamp: serverTimestamp()
    };
    
    await addDoc(timelineRef, dataToSave);
    return { success: true };
  } catch (error) {
    console.error("Error adding timeline entry: ", error);
    return { success: false, error: error.message };
  }
};

// Get all timeline entries for a shipment
export const getTimelineEntries = async (trackingNumber) => {
  try {
    const timelineRef = collection(db, SHIPMENTS_COLLECTION, trackingNumber, TIMELINE_SUBCOLLECTION);
    const q = query(timelineRef, orderBy('timestamp', 'asc'));
    const querySnapshot = await getDocs(q);
    
    const entries = [];
    querySnapshot.forEach((doc) => {
      entries.push({ id: doc.id, ...doc.data() });
    });
    
    return { success: true, data: entries };
  } catch (error) {
    console.error("Error fetching timeline: ", error);
    return { success: false, error: error.message };
  }
};

// ============================================================================
// INQUIRIES & MESSAGES (B2B Quotes, Contact Form, General Inquiries)
// ============================================================================
const INQUIRIES_COLLECTION = 'inquiries';

// Save new inquiry to Firestore and localStorage
export const saveInquiry = async (inquiryData) => {
  try {
    const inquiryRef = collection(db, INQUIRIES_COLLECTION);
    const docData = {
      ...inquiryData,
      createdAt: serverTimestamp(),
      createdTimeStr: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
      status: inquiryData.status || 'New'
    };
    const docSnap = await addDoc(inquiryRef, docData);
    
    // Also save to local storage backup
    const localId = docSnap.id;
    const backupItem = { id: localId, ...docData, createdAt: new Date().toISOString() };
    const localInquiries = JSON.parse(localStorage.getItem('madneshwar_inquiries') || '[]');
    localInquiries.unshift(backupItem);
    localStorage.setItem('madneshwar_inquiries', JSON.stringify(localInquiries.slice(0, 100)));

    return { success: true, id: docSnap.id };
  } catch (error) {
    console.warn("Firestore save inquiry failed, saving to localStorage backup: ", error);
    // Fallback to localStorage
    const localId = 'local_' + Date.now();
    const backupItem = {
      id: localId,
      ...inquiryData,
      createdAt: new Date().toISOString(),
      createdTimeStr: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
      status: inquiryData.status || 'New'
    };
    const localInquiries = JSON.parse(localStorage.getItem('madneshwar_inquiries') || '[]');
    localInquiries.unshift(backupItem);
    localStorage.setItem('madneshwar_inquiries', JSON.stringify(localInquiries.slice(0, 100)));

    return { success: true, id: localId, isOffline: true };
  }
};

// Get all inquiries from Firestore (with localStorage offline fallback)
export const getAllInquiries = async () => {
  try {
    const inquiriesRef = collection(db, INQUIRIES_COLLECTION);
    const q = query(inquiriesRef, orderBy('createdAt', 'desc'));
    const querySnapshot = await getDocs(q);
    
    const firestoreInquiries = [];
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      firestoreInquiries.push({
        id: doc.id,
        ...data,
        createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt || new Date().toISOString()
      });
    });

    // Update localStorage cache with clean, de-duplicated Firestore records
    localStorage.setItem('madneshwar_inquiries', JSON.stringify(firestoreInquiries));

    return { success: true, data: firestoreInquiries };
  } catch (error) {
    console.warn("Firestore fetch inquiries error, loading local cache: ", error);
    const localInquiries = JSON.parse(localStorage.getItem('madneshwar_inquiries') || '[]');
    return { success: true, data: localInquiries, isOffline: true };
  }
};

// Delete inquiry
export const deleteInquiryData = async (inquiryId) => {
  try {
    if (!inquiryId.startsWith('local_')) {
      const docRef = doc(db, INQUIRIES_COLLECTION, inquiryId);
      await deleteDoc(docRef);
    }
    // Remove from localStorage
    const localInquiries = JSON.parse(localStorage.getItem('madneshwar_inquiries') || '[]');
    const filtered = localInquiries.filter(i => i.id !== inquiryId);
    localStorage.setItem('madneshwar_inquiries', JSON.stringify(filtered));

    return { success: true };
  } catch (error) {
    console.error("Error deleting inquiry: ", error);
    // Remove from localStorage anyway
    const localInquiries = JSON.parse(localStorage.getItem('madneshwar_inquiries') || '[]');
    const filtered = localInquiries.filter(i => i.id !== inquiryId);
    localStorage.setItem('madneshwar_inquiries', JSON.stringify(filtered));
    return { success: true };
  }
};

// Update inquiry status (e.g. Read, Contacted, Resolved)
export const updateInquiryStatus = async (inquiryId, newStatus) => {
  try {
    if (!inquiryId.startsWith('local_')) {
      const docRef = doc(db, INQUIRIES_COLLECTION, inquiryId);
      await updateDoc(docRef, { status: newStatus });
    }
    // Update in localStorage
    const localInquiries = JSON.parse(localStorage.getItem('madneshwar_inquiries') || '[]');
    const item = localInquiries.find(i => i.id === inquiryId);
    if (item) {
      item.status = newStatus;
      localStorage.setItem('madneshwar_inquiries', JSON.stringify(localInquiries));
    }
    return { success: true };
  } catch (error) {
    console.error("Error updating inquiry status: ", error);
    return { success: false, error: error.message };
  }
};
