import { useCallback, useEffect, useState } from "react";
import type { User } from "firebase/auth";

import "./App.css";

import { DeckPicker } from "@/components/DeckPicker";
import { FlashcardDeck } from "@/components/FlashcardDeck";
import {
  loginWithGoogle,
  logout,
  subscribeToAuthState,
} from "@/services/authService";
import type { DeckInfo, DeckIndex } from "./types/deck";
import {
  getAllDecks,
  getReviews,
  getDeckIndex,
  saveDeckIndex,
  saveReview,
} from "./services/deckService";
import type { ReviewDocument, SessionMode } from "./types/review";
import { useAppUpdate } from "./utils/useAppUpdate";

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDecksLoading, setIsDecksLoading] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);
  const [deckError, setDeckError] = useState<string | null>(null);
  const [decks, setDecks] = useState<DeckInfo[]>([]);
  const [selectedDeckId, setSelectedDeckId] = useState<string | null>(null);
  const [sessionMode, setSessionMode] = useState<SessionMode>("study");
  const [sessionReady, setSessionReady] = useState(false);
  const [reviewData, setReviewData] = useState<ReviewDocument[]>([]);
  const [deckIndex, setDeckIndex] = useState<DeckIndex | null>(null);
  const selectedDeck = decks.find((deck) => deck.id === selectedDeckId) ?? null;
  const [updateFlag, setUpdateFlag] = useState(false);

  // Never reload while learning, reviewing, or signing in.
  useAppUpdate(Boolean(user) && !isLoading && !selectedDeckId && !isSeeding);

  useEffect(() => {
    return subscribeToAuthState((currentUser) => {
      setUser(currentUser);
      setIsLoading(false);
      setSelectedDeckId(null);
      setSessionReady(false);

      if (!currentUser) {
        setDecks([]);
        setDeckError(null);
      }
    });
  }, []);

  useEffect(() => {
    let isCurrent = true;

    async function loadDecks() {
      if (!user) {
        return;
      }
      setIsDecksLoading(true);
      setDeckError(null);

      try {
        const loadedDecks = await getAllDecks();

        if (isCurrent) {
          setDecks(loadedDecks);
        }
      } catch (error) {
        console.error(error);

        if (isCurrent) {
          setDeckError("카드 묶음을 불러오지 못했습니다.");
        }
      } finally {
        if (isCurrent) {
          setIsDecksLoading(false);
        }
      }
    }

    void loadDecks();

    return () => {
      isCurrent = false;
    };
  }, [user]);
  useEffect(() => {
    if (!user || !selectedDeckId) return;
    let current = true;
    const uid = user.uid;
    const deckId = selectedDeckId;
    Promise.all([getReviews(uid, deckId), sessionMode === "study" ? getDeckIndex(uid, deckId) : Promise.resolve(null)])
      .then(([reviews, index]) => {
        if (!current) return;
        setReviewData(reviews);
        setDeckIndex(index ?? null);
        setUpdateFlag(true);
        setSessionReady(true);
      })
      .catch(error => {
        if (!current) return;
        console.error(error);
        setDeckError("사용자 카드 묶음을 불러오지 못했습니다.");
        setSelectedDeckId(null);
      });
    return () => { current = false; };
  }, [user, selectedDeckId, sessionMode]);

  const selectDeck = (deckId: string, mode: SessionMode) => {
    setSessionReady(false);
    setUpdateFlag(false);
    setReviewData([]);
    setDeckIndex(null);
    setDeckError(null);
    setSessionMode(mode);
    setSelectedDeckId(deckId);
  };

  const seedSampleDecks = async () => {
    if (!user) {
      return;
    }

    setIsSeeding(true);
    setDeckError(null);

    try {
      const decks = await getAllDecks();
      setDecks(decks);
    } catch (error) {
      console.error(error);
      setDeckError("샘플 카드 묶음을 저장하지 못했습니다.");
    } finally {
      setIsSeeding(false);
    }
  };

  const saveReviewedCard = useCallback(
    async (review: ReviewDocument) => {
      if (!user || !selectedDeck) return;

      try {
        await saveReview(
          user.uid,
          selectedDeck.id,
          review.cardId,
          review.review,
        );

        setReviewData((prev) => {
          const index = prev.findIndex((r) => r.cardId === review.cardId);

          if (index === -1) {
            return [...prev, review];
          }

          const next = [...prev];
          next[index] = review;
          return next;
        });

        if (sessionMode === "study" && (deckIndex == null || review.cardId > deckIndex.unlockedIndex)) {
          await saveDeckIndex(user.uid, selectedDeck.id, {
            unlockedIndex: review.cardId,
          });

          setDeckIndex({
            unlockedIndex: review.cardId,
          });
        }

        // console.log("복습 결과가 저장되었습니다.");
      } catch (error) {
        console.error(error);
        setDeckError("복습 결과를 저장하지 못했습니다.");
        throw error;
      }
    },
    [user, selectedDeck, setReviewData, deckIndex, setDeckIndex, sessionMode],
  );

  if (isLoading) {
    return <p className="loading">Loading...</p>;
  }

  if (!user) {
    return (
      <main className="app-shell auth-shell">
        <section className="auth-panel">
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              gap: "5px",
            }}
          >
            <img
              src="/ghost.png"
              width="50"
              height="50"
              // style={{ position: "absolute", top: "10px", left: "100px" }}
              alt="Ripassooo"
              className="logo"
            />
            <h1>Ripasso</h1>
          </div>
          <p className="auth-copy">망각과 떠올림을 위한 복습</p>
          <button className="primary-button" onClick={loginWithGoogle}>
            Google Login
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <header className="top-bar">
        <span style={{ position: "relative" }}>
          <img
            src="/ghost.png"
            width="40"
            height="40"
            style={{ position: "absolute", top: "10px", left: "100px" }}
            alt="Ripassooo"
            className="logo"
          />
          <div>
            <p className="eyebrow">오늘의 Ripasso</p>
            <p className="user-name">{user.displayName ?? user.email}</p>
          </div>
        </span>
        <button className="secondary-button" onClick={logout}>
          로그아웃
        </button>
      </header>
      {deckError ? <p className="status-message error">{deckError}</p> : null}
      {isDecksLoading ? (
        <p className="loading">카드 묶음을 불러오는 중...</p>
      ) : selectedDeck && !sessionReady ? (
        <p className="loading">카드를 불러오는 중...</p>
      ) : selectedDeck ? (
        <FlashcardDeck
          deckInfo={selectedDeck}
          key={selectedDeck.id + ":" + sessionMode}
          mode={sessionMode}
          title={selectedDeck.title}
          onBackToDecks={() => setSelectedDeckId(null)}
          updateFlag={updateFlag}
          setUpdateFlag={setUpdateFlag}
          reviews={reviewData}
          onReviewCard={saveReviewedCard}
          deckIndex={deckIndex}
        />
      ) : (
        <DeckPicker
          decks={decks}
          user={user}
          isSeeding={isSeeding}
          onSeedDecks={seedSampleDecks}
          onSelectDeck={selectDeck}
        />
      )}
    </main>
  );
}

export default App;
