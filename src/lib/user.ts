import { db } from './firebase';
import { doc, getDoc, updateDoc, increment, serverTimestamp } from 'firebase/firestore';

export async function updateTrainingStreak(userId: string) {
  const userRef = doc(db, 'users', userId);
  const userDoc = await getDoc(userRef);

  if (userDoc.exists()) {
    const data = userDoc.data();
    const lastActive = data.last_active?.toDate();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (lastActive) {
      const lastActiveDate = new Date(lastActive);
      lastActiveDate.setHours(0, 0, 0, 0);

      const diffDays = Math.floor((today.getTime() - lastActiveDate.getTime()) / (1000 * 60 * 60 * 24));

      if (diffDays === 1) {
        // Continuous streak
        await updateDoc(userRef, {
          streak: increment(1),
          last_active: serverTimestamp()
        });
      } else if (diffDays > 1) {
        // Streak broken
        await updateDoc(userRef, {
          streak: 1,
          last_active: serverTimestamp()
        });
      } else if (diffDays === 0) {
        // Already active today
        await updateDoc(userRef, {
          last_active: serverTimestamp()
        });
      }
    } else {
      // First time
      await updateDoc(userRef, {
        streak: 1,
        last_active: serverTimestamp()
      });
    }
  }
}
