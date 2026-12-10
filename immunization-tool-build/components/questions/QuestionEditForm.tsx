'use client';
// Edit a question's text (Home's Open Questions and Visit Prep): Cancel and Save, with
// an underlined Delete at the right of the same row. Delete asks first ("Delete this question?
// This can't be undone." Keep it / Delete), like deleting an entry or an appointment.
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';

import { useDeleteQuestion, useUpdateQuestion } from '@/lib/api/hooks';
import type { Question } from '@/lib/api/schemas';
import { Button } from '@/components/design-system/atoms/Button';
import { TextArea } from '@/components/design-system/atoms/FormControl';
import { LinkButton } from '@/components/design-system/atoms/TextLink';
import s from './questionEditForm.module.css';

export function QuestionEditForm({ childId, question, onDone, className }: { childId: string; question: Question; onDone(): void; className?: string }) {
  const t = useTranslations('visitPrep');
  const tErr = useTranslations('errors');
  const update = useUpdateQuestion(childId);
  const remove = useDeleteQuestion(childId);
  const [draft, setDraft] = useState(question.text);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const uid = useId();
  // Focus follows the swap: to Keep it when the question opens, back to Delete when it closes.
  const actionsRef = useRef<HTMLDivElement>(null);
  const asked = useRef(false);
  useEffect(() => {
    if (confirmDelete) actionsRef.current?.querySelector<HTMLButtonElement>('[data-keep]')?.focus();
    else if (asked.current) actionsRef.current?.querySelector<HTMLButtonElement>('[data-delete]')?.focus();
    asked.current = confirmDelete;
  }, [confirmDelete]);

  return (
    <form
      className={`${s.form} ${className ?? ''}`}
      onSubmit={(e) => {
        e.preventDefault();
        // The question needs text.
        if (!draft.trim()) return;
        update.mutate({ id: question.id, patch: { text: draft.trim(), updatedAt: question.updatedAt } }, { onSuccess: onDone });
      }}
    >
      <label htmlFor={`${uid}-edit`} className="visually-hidden">
        {t('editLabel')}
      </label>
      <TextArea size="sm" id={`${uid}-edit`} value={draft} onChange={(e) => setDraft(e.target.value)} />
      <div ref={actionsRef}>
        {confirmDelete ? (
          <div className={s.confirmBox} role="group" aria-label={t('deleteQuestionConfirm')}>
            <p>{t('deleteQuestionConfirm')}</p>
            <div className={s.buttons}>
              <Button data-keep type="button" onClick={() => setConfirmDelete(false)} disabled={remove.isPending}>
                {t('keepQuestion')}
              </Button>
              <Button type="button" variant="primary" onClick={() => remove.mutate(question.id)} disabled={remove.isPending}>
                {t('deleteQuestionYes')}
              </Button>
            </div>
          </div>
        ) : (
          <div className={s.buttons}>
            <Button type="button" onClick={onDone}>
              {t('cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={!draft.trim() || update.isPending}>
              {t('save')}
            </Button>
            <LinkButton
              data-delete
              className={s.delete}
              strong={false}
              onClick={() => setConfirmDelete(true)}
              aria-label={t('deleteQuestionFor', { text: question.text })}
            >
              {t('deleteQuestion')}
            </LinkButton>
          </div>
        )}
      </div>
      {(update.isError || remove.isError) && (
        <p role="alert" className={s.error}>
          {tErr('saveFailed')}
        </p>
      )}
    </form>
  );
}
