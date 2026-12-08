using Microsoft.EntityFrameworkCore;

namespace EfCheck;

// TPH (standard): Animal -> Dog, Cat
public abstract class Animal
{
    public int Id { get; set; }
    public string Name { get; set; } = null!;
    public string? Nickname { get; set; }
}
public class Dog : Animal { public string Breed { get; set; } = null!; public int Barks { get; set; } }
public class Cat : Animal { public bool Indoor { get; set; } }

// TPT
public abstract class Vehicle { public int Id { get; set; } public string Plate { get; set; } = null!; }
public class Car : Vehicle { public int Doors { get; set; } }
public class Truck : Vehicle { public decimal Load { get; set; } }

// TPC
public abstract class Shape { public int Id { get; set; } public string Label { get; set; } = null!; }
public class Circle : Shape { public double Radius { get; set; } }
public class Square : Shape { public double Side { get; set; } }

// Owned
public class Address { public string Street { get; set; } = null!; public string? Zip { get; set; } public Geo Geo { get; set; } = null!; }
public class Geo { public double Lat { get; set; } public double Lng { get; set; } }
public class Billing { public string Iban { get; set; } = null!; public string? Note { get; set; } }
public class Phone { public string Number { get; set; } = null!; public string? Kind { get; set; } }
public class Customer
{
    public int Id { get; set; }
    public string Email { get; set; } = null!;
    public string? Tax { get; set; }
    public Address Home { get; set; } = null!;
    public Billing Billing { get; set; } = null!;
    public List<Phone> Phones { get; set; } = new();
    public List<Order> Orders { get; set; } = new();
}

public class Supplier { public int Id { get; set; } public string Name { get; set; } = null!; public List<Phone> Phones { get; set; } = new(); public List<Phone> Faxes { get; set; } = new(); }

[Index(nameof(Number), nameof(CustomerId), IsUnique = true)]
[Index(nameof(Placed))]
public class Order
{
    public int Id { get; set; }
    public int Number { get; set; }
    public DateTime Placed { get; set; }
    public int CustomerId { get; set; }
    public Customer Customer { get; set; } = null!;
    public string? Reference { get; set; }
}

// Many-to-many
public class Post { public int Id { get; set; } public string Title { get; set; } = null!; public List<Tag> Tags { get; set; } = new(); }
public class Tag { public int Id { get; set; } public string Name { get; set; } = null!; public List<Post> Posts { get; set; } = new(); }
public class Student { public int Id { get; set; } public string Name { get; set; } = null!; public List<Course> Courses { get; set; } = new(); }
public class Course { public int Id { get; set; } public string Title { get; set; } = null!; public List<Student> Students { get; set; } = new(); }
public class Member { public int Id { get; set; } public string Name { get; set; } = null!; public List<Club> Clubs { get; set; } = new(); public List<Joined> Joins { get; set; } = new(); }
public class Club { public int Id { get; set; } public string Name { get; set; } = null!; public List<Member> Members { get; set; } = new(); public List<Joined> Joins { get; set; } = new(); }
public class Joined { public int MemberId { get; set; } public int ClubId { get; set; } public Member Member { get; set; } = null!; public Club Club { get; set; } = null!; public DateTime Since { get; set; } }

// Indexes
public class Product
{
    public int Id { get; set; }
    public string Sku { get; set; } = null!;
    public string? Barcode { get; set; }
    public string Category { get; set; } = null!;
    public int Stock { get; set; }
    public int Rank { get; set; }
}

public class ShopContext : DbContext
{
    public DbSet<Animal> Animals => Set<Animal>();
    public DbSet<Vehicle> Vehicles => Set<Vehicle>();
    public DbSet<Shape> Shapes => Set<Shape>();
    public DbSet<Customer> Customers => Set<Customer>();
    public DbSet<Order> Orders => Set<Order>();
    public DbSet<Post> Posts => Set<Post>();
    public DbSet<Tag> Tags => Set<Tag>();
    public DbSet<Student> Students => Set<Student>();
    public DbSet<Course> Courses => Set<Course>();
    public DbSet<Member> Members => Set<Member>();
    public DbSet<Club> Clubs => Set<Club>();
    public DbSet<Product> Products => Set<Product>();
    public DbSet<Supplier> Suppliers => Set<Supplier>();

    protected override void OnConfiguring(DbContextOptionsBuilder o) => o.UseSqlServer("Server=.;Database=x;Trusted_Connection=True");

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<Animal>().UseTphMappingStrategy();
        b.Entity<Dog>();
        b.Entity<Cat>();
        b.Entity<Vehicle>().UseTptMappingStrategy();
        b.Entity<Car>().ToTable("Cars");
        b.Entity<Truck>().ToTable("Trucks");
        b.Entity<Shape>().UseTpcMappingStrategy();
        b.Entity<Circle>().ToTable("Circles");
        b.Entity<Square>().ToTable("Squares");

        b.Entity<Customer>(c =>
        {
            c.OwnsOne(x => x.Home, h => h.OwnsOne(a => a.Geo));
            c.OwnsOne(x => x.Billing, bl => bl.ToTable("CustomerBilling"));
            c.OwnsMany(x => x.Phones);
            c.HasIndex(x => x.Tax).IsUnique();
        });

        b.Entity<Supplier>(s => { s.OwnsMany(x => x.Phones); s.OwnsMany(x => x.Faxes); });
        b.Entity<Student>().HasMany(s => s.Courses).WithMany(c => c.Students)
            .UsingEntity<Dictionary<string, object>>("Enrollment",
                r => r.HasOne<Course>().WithMany().HasForeignKey("CourseRef"),
                l => l.HasOne<Student>().WithMany().HasForeignKey("StudentRef"),
                j => { j.Property<DateTime>("Enrolled"); j.HasKey("StudentRef", "CourseRef"); });
        b.Entity<Member>().HasMany(m => m.Clubs).WithMany(c => c.Members).UsingEntity<Joined>();

        b.Entity<Product>(p =>
        {
            p.HasIndex(x => x.Sku).IsUnique();
            p.HasIndex(x => new { x.Category, x.Rank });
            p.HasIndex(x => new { x.Category, x.Stock }).IsUnique().HasDatabaseName("UX_Product_CategoryStock");
            p.HasIndex(x => x.Barcode).IsUnique().HasFilter("[Barcode] IS NOT NULL").HasDatabaseName("UX_Product_Barcode");
            p.HasIndex(x => x.Stock).HasFilter("[Stock] > 0");
        });
    }
}

public static class Program { public static void Main() { } }
