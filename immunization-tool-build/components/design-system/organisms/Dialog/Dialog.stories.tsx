import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';
import { Button } from '../../atoms/Button';
import { FieldLabel } from '../../atoms/FieldText';
import { TextArea } from '../../atoms/FormControl';
import { FormField } from '../../molecules/FormField';
import { Dialog } from './Dialog';

const meta = { title: 'Organisms/Dialog', component: Dialog } satisfies Meta<typeof Dialog>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Home's "Question +" dialog. Open it, then try Escape, the X and the backdrop. */
export const QuestionDialog: Story = {
  args: { title: 'Add a question', onClose: () => {}, children: null },
  render: function Render() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Button onClick={() => setOpen(true)}>Open the dialog</Button>
        {open && (
          <Dialog
            title="Add a question"
            onClose={() => setOpen(false)}
            onSubmit={(e) => {
              e.preventDefault();
              setOpen(false);
            }}
            footer={
              <>
                <Button onClick={() => setOpen(false)}>Cancel</Button>
                <Button variant="primary" type="submit">
                  Save
                </Button>
              </>
            }
          >
            <FormField>
              <FieldLabel htmlFor="q">Question</FieldLabel>
              <TextArea id="q" />
            </FormField>
          </Dialog>
        )}
      </>
    );
  },
};
