import { addDoc, collection, getDocs, limit, query, where } from 'firebase/firestore';
import { auth, db, logFirestoreError, OperationType, withFirestoreTimeout } from '@/lib/firebase';
import type { QuizItem, QuizQuestion } from '@/types';

export interface CreateQuizInput {
  title: string;
  subject: string;
  author: string;
  questions: QuizQuestion[];
  isDemoUser?: boolean;
}

export const quizService = {
  async listPublishedQuizzes(maxResults = 30): Promise<QuizItem[]> {
    try {
      const q = query(
        collection(db, 'global_quizzes'),
        where('status', '==', 'published'),
        limit(maxResults)
      );
      const snap = await withFirestoreTimeout(getDocs(q), 3000);
      const list: QuizItem[] = [];
      snap.forEach((docSnap) => {
        list.push({ id: docSnap.id, ...(docSnap.data() as Omit<QuizItem, 'id'>) });
      });
      return list;
    } catch (error) {
      logFirestoreError(error, OperationType.LIST, 'global_quizzes');
      return [];
    }
  },

  async createQuiz(input: CreateQuizInput): Promise<QuizItem> {
    const tokenReward = Math.min(300, 100 + input.questions.length * 20);
    const quizPayload: Omit<QuizItem, 'id'> & { authorUid?: string } = {
      title: input.title,
      subject: input.subject || 'Didattica Generale',
      author: input.author,
      ...(auth.currentUser?.uid ? { authorUid: auth.currentUser.uid } : {}),
      questionsCount: input.questions.length,
      tokenReward,
      hitlStatus: 'approved',
      status: 'published',
      createdAt: new Date().toISOString(),
      questions: input.questions,
    };

    if (!input.isDemoUser) {
      try {
        const docRef = await withFirestoreTimeout(
          addDoc(collection(db, 'global_quizzes'), quizPayload),
          2500
        );
        return { id: docRef.id, ...quizPayload };
      } catch (error) {
        logFirestoreError(error, OperationType.CREATE, 'global_quizzes');
      }
    }

    return { id: `quiz-${Date.now()}`, ...quizPayload };
  },
};
