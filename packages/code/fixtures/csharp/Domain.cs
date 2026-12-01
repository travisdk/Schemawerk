using System;
using System.Collections.Generic;

namespace Library.Domain;

public interface IBorrowable
{
    bool IsAvailable { get; }
    void Borrow(Member member, DateTime due);
    Loan? Return();
}

public enum Genre
{
    Fiction,
    Science = 10,
    History
}

public abstract class Item : IBorrowable
{
    private readonly List<Loan> _loans = new();
    public static int Count;
    public int Id { get; set; }
    public string Title { get; set; } = "";
    public string? Subtitle { get; set; }
    public Genre Genre { get; set; }
    public Author? Author { get; set; }
    public IReadOnlyList<Loan> Loans => _loans;
    protected decimal ReplacementCost { get; init; }

    public bool IsAvailable => _loans.Count == 0;
    public abstract int LoanDays();
    public virtual void Borrow(Member member, DateTime due) { }
    public Loan? Return() => null;
    public static Item Parse(string text, bool strict = false) => throw new NotImplementedException();
}

public class Book : Item
{
    public string Isbn { get; set; } = "";
    public int Pages { get; set; }
    public override int LoanDays() => 21;
}

public sealed class Dvd : Item
{
    public TimeSpan Length { get; set; }
    public override int LoanDays() => 7;
}

public class Author
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public ICollection<Book> Books { get; set; } = new List<Book>();
}

public class Member
{
    public Guid Id { get; set; }
    public required string Name { get; set; }
    public Address[] Addresses { get; set; } = Array.Empty<Address>();
    public List<Loan> Loans { get; } = new();
    private string _pin = "";
    public Member(string name) { Name = name; }
}

public class Loan
{
    public int Id { get; set; }
    public Item Item { get; set; } = null!;
    public Member Member { get; set; } = null!;
    public DateTime Due { get; set; }
}

public record Address(string Street, string City);

public struct Point
{
    public double X;
    public double Y;
}

public class Repository<T> where T : class
{
    private readonly Dictionary<int, T> _items = new();
    public T? Find(int id) => _items.GetValueOrDefault(id);
    public void Add(T item, int id) { _items[id] = item; }
}
