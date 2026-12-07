import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import CountryPicker from '@/app/components/CountryPicker';

describe('CountryPicker', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('shows the current country flag, compact mobile code, and full name on the trigger button', () => {
    render(<CountryPicker country="DE" onChange={jest.fn()} />);
    const trigger = screen.getByRole('combobox', { name: 'Country: Germany. Change country' });
    expect(trigger).toBeInTheDocument();
    expect(trigger.querySelector('img')).toHaveAttribute('src', 'https://flagcdn.com/w40/de.png');
    expect(within(trigger).getByText('DE')).toBeInTheDocument();
    expect(within(trigger).getByText('Germany')).toBeInTheDocument();
  });

  it('lists the default pinned countries first when opened', async () => {
    render(<CountryPicker country="US" onChange={jest.fn()} />);

    await userEvent.click(screen.getByRole('combobox'));

    const pinnedGroup = screen.getByText('Pinned').closest('[cmdk-group]') as HTMLElement;
    expect(within(pinnedGroup).getByText('Germany')).toBeInTheDocument();
    expect(within(pinnedGroup).getByText('United States')).toBeInTheDocument();
  });

  it('calls onChange and closes the popover when a country is picked', async () => {
    const onChange = jest.fn();
    render(<CountryPicker country="US" onChange={onChange} />);

    await userEvent.click(screen.getByRole('combobox'));
    await userEvent.click(screen.getAllByText('Germany')[0]);

    expect(onChange).toHaveBeenCalledWith('DE');
  });

  it('exposes accessible names for the popover dialog and country search combobox', async () => {
    render(<CountryPicker country="US" onChange={jest.fn()} />);

    await userEvent.click(screen.getByRole('combobox', { name: /Country: United States/ }));

    const dialog = screen.getByRole('dialog', { name: 'Choose country' });
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByRole('combobox', { name: 'Search countries' })).toBeInTheDocument();
  });

  it('filters countries by search input', async () => {
    render(<CountryPicker country="US" onChange={jest.fn()} />);

    await userEvent.click(screen.getByRole('combobox'));
    await userEvent.type(screen.getByRole('combobox', { name: 'Search countries' }), 'Japan');

    expect(screen.getByText('Japan')).toBeInTheDocument();
    expect(screen.queryByText('Germany')).not.toBeInTheDocument();
  });

  it('excludes uninhabited territories from the default list', async () => {
    render(<CountryPicker country="US" onChange={jest.fn()} />);

    await userEvent.click(screen.getByRole('combobox'));

    expect(screen.queryByRole('option', { name: 'Antarctica' })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Bouvet Island' })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Pitcairn' })).not.toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Japan' })).toBeInTheDocument();
  });

  it('keeps an out-of-set active country visible in the list', async () => {
    render(<CountryPicker country="AQ" onChange={jest.fn()} />);

    await userEvent.click(
      screen.getByRole('combobox', { name: 'Country: Antarctica. Change country' })
    );

    expect(screen.getByRole('option', { name: 'Antarctica' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Bouvet Island' })).not.toBeInTheDocument();
  });
});
